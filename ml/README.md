# ml: acne and wrinkle models for the face scan

Two learned models feed `services/vision`. Both are **non-commercial demo models** (see licences) and neither has been
validated on South Asian skin, which is the target market.

| Model | What | Origin | Status |
|---|---|---|---|
| **Acne detector** | finds individual lesions (centre + radius) | trained here: ResNet-18 CenterNet on ACNE04 + Acne04-v2 labels | validated on the held-out fold-0 test split (numbers below) |
| **Wrinkle segmenter** | thin crease mask, reported as per-region density | released U-Net of Moon et al., ICPR 2024 (FFHQ-Wrinkle) | **experimental**: works visually, published scores NOT reproduced |

Everything runs in a venv: `python3.13 -m venv .venv && .venv/bin/pip install -r requirements.txt`, then `export PYTHONPATH=$PWD`.
Tests: `pytest common wrinkle acne`.

## Data and licences

| Data | Used for | Licence / terms |
|---|---|---|
| [ACNE04](https://github.com/xpwu95/LDL) (Wu et al., ICCV 2019) | acne training and test images, official 5-fold split | "free for academic usage"; other uses need the authors' permission |
| [Acne04-v2 labels](https://github.com/AIpourlapeau/acne04v2) (Gazeau et al., MICCAI 2024) | lesion circles (1,204 images, 32,443 lesions) | no licence stated |
| [FFHQ-Wrinkle](https://github.com/labhai/ffhq-wrinkle-dataset) (Moon et al., ICPR 2024) | wrinkle masks, evaluation, pretrained U-Net | CC BY-NC-SA 4.0 (same as FFHQ); individual Flickr licences apply |
| FFHQ 1024 mirror `pravsels/FFHQ_1024` | the images for the wrinkle test subset | FFHQ terms |

Downloaded data and weights live in `ml/data/` and `ml/runs/` (git-ignored). **No dataset and no model file is committed.**
The authors' U-Net *code* is GPLv3 and is not copied: `wrinkle/unet.py` is an independent implementation with matching
layer names so the released checkpoint loads strictly (0 missing / 0 unexpected keys, 17.264 M parameters, as in the paper).
Checkpoints from the web are loaded with `torch.load(..., weights_only=True)`.

## Acne model

```bash
# 1. data: ACNE04 (Google Drive, see its README) -> Classification/ folder, plus Acne04-v2_annotations.json
python -m acne.prepare --raw <.../Classification> --ann <Acne04-v2_annotations.json>   # 870 train / 96 val / 238 test
# 2. train (Apple GPU via MPS, ~1.5 h for 30 epochs) and evaluate
python -m acne.train --epochs 30 --out runs/acne
python -m acne.eval --ckpt runs/acne/best.pt --split test --out runs/acne/test_metrics.json
# 3. export to the service
python -m acne.export_onnx --ckpt runs/acne/best.pt --thr <val threshold> --metrics runs/acne/test_metrics.json
```

Design: ResNet-18 (ImageNet) + FPN-style decoder, stride-4 heads for a lesion-centre heatmap, log-radius and sub-cell
offset (CenterNet). Conv-only, so it exports to ONNX with dynamic size; peak extraction (3x3 NMS) is plain numpy.
Images are normalised so the face is 54% of the width: both ACNE04 and FFHQ measure 0.54 (median, via MediaPipe landmarks),
so the service scales the face to 486 px (0.54 x 896) before inference.

Data cleaning: 90 of 32,443 annotations dropped (radius outside 2-120 px, e.g. one of 5,481 px).
There are no lesion-type labels, so every detection is reported with `cls: "other"`.

**Results** (shipped model: epoch 6 of a 30-epoch run that was cut off at epoch 11 when the session ended; best validation
checkpoint kept. Re-running the full 30 epochs is the obvious next improvement.)

Held-out fold-0 test split, 238 images, score threshold 0.4 (chosen on validation):

| Metric | Value |
|---|---|
| AP @ IoU 0.3 / 0.5 | 0.529 / 0.322 |
| Precision / recall / F1 @ IoU 0.3 | 0.62 / 0.45 / 0.52 |
| Lesion count vs dermatologist: correlation / mean abs. error | 0.73 / 10.6 (model undercounts: 18.4 vs 25.3 per image) |
| Severity grade from the count (Hayashi bands): exact / within one grade | 60.5% / 97.5% |

Through the full service path (landmarks, skin mask, scaling) on 16 test faces: 207 of 310 labelled lesions found on
facial skin, count correlation 0.84. Only 36% of lesions fall inside the app's 5 display regions, which is why results
also carry a whole-face `faceAcne.count` (used for the acne score) besides the per-region lists.

**Scale normalisation uses face height**, not width: ACNE04 photos are taken from the side (none of 57 sampled photos is
frontal), which foreshortens face width; height (landmark 10 to 152) is pose-invariant. Face height is 0.832 of the
image width in ACNE04, so faces are scaled to 745 px tall before inference.

### Fine-tuning on Bangladeshi faces

The app collects consented photos (adults only, separate opt-in on the scan result) and dermatologists label them at `/bn/label`.
Two experts label each photo without seeing each other's work; a disagreement goes to a third. Only lesions marked by at least two
experts are exported, and the train/val/test split is by person. The drawn demo faces are never exported.

```bash
# 1. press export on /bn/label  ->  .dataset/export.json
python -m acne.train_bd              # prepare, check the amount of data, fine-tune, compare with the current model
python -m acne.train_bd --install    # the same, and replace the model in services/vision if the new one is better
python -m acne.train_bd --trial      # try every step on too little data; never installs
```

It refuses to train until there are enough **people** (not photos) per split and per skin tone. The targets are in
`src/content/training-targets.json` and shown as progress bars on `/bn/label`; they are a starting estimate, not a statistical
power calculation. "Better" means a higher AP on the Bangladeshi test people in at least 95% of resamples, no larger count error, and
no skin tone that got clearly worse. Training always starts from the ACNE04 weights, so photos withdrawn since the last run drop out
of the next model; the installed model keeps what it learned until then.

For demonstrations, `python tools/synth_bd.py --out ../.demo-data/dataset` draws a labelled set of artificial faces; press export on
`/bn/label` as the demo expert and run `python -m acne.train_bd --demo --epochs 4`. It never installs a model.

**No Bangladeshi model exists yet**: no consented photos have been collected, and the pipeline was only run on generated images.
The ACNE04 starting weights are for non-commercial use, so a paid product needs its own starting data or permission from the authors.

## Wrinkle model (experimental)

The released stage-2 U-Net takes 4 channels: skin-masked RGB plus a **texture map** `T = (1 - I / (1 + G_5(I))) * 255`
(21x21 Gaussian, paper Eq. 1). `wrinkle/texture.py` and the service implement it identically (shared hash test).
The authors mask non-skin with BiSeNet; the service uses a landmark mask (face oval minus eyes, brows and lips), which
agrees with BiSeNet at IoU 0.56 on the 24 evaluation faces (precision 0.75, recall 0.69).

**What I could and could not verify**

| Check | Result |
|---|---|
| Released weights load into the independent U-Net | exact: 0 missing / 0 unexpected keys, 17.264 M params |
| ONNX export vs PyTorch | max difference 4e-5 on an unseen size |
| Qualitative output on real faces | good: traces crow's feet, under-eye lines, nasolabial folds, forehead lines; empty on smooth skin |
| Published F1 0.644 / JSI 0.483 (paper, N=100) | **not reproduced**: F1 0.06 / JSI 0.03 on the 24 of 100 test images reachable from the mirror |
| Predicted amount vs annotated amount across images | **no relationship** (Pearson -0.38, Spearman -0.11, n = 24) |

Ruled out as the cause: CPU vs Apple GPU (identical output), input channel order, masking variants, missing texture
channel, a global image/mask shift (best-fit shift averages ~0 with wide spread), and a 10 px tolerance only lifts F1 to 0.24.
Not ruled out: a different texture-map scaling in the released weak masks (a stage-1 check was inconclusive, r = 0.35),
a different evaluation protocol in the paper, or a mismatch between the released checkpoint and the paper's.
Only 24 of the 100 test images are on the mirror (FFHQ ids < 3700), so the sample is small.

Consequently `wrinkleDensity` is flagged `experimental` in every result, shown in muted type with a warning in the app,
and is **never** fused into `SkinState`, the decision engine or the AI prompt (tests enforce this).

```bash
python -m wrinkle.fetch_eval_data                       # 24 test images + masks + parsing labels (needs gdown)
python -m wrinkle.eval_ffhq --ckpt <stage2_unet.pth>    # JSI / F1 / accuracy
python -m wrinkle.export_onnx --ckpt <stage2_unet.pth>  # -> services/vision/models/wrinkle.{onnx,json}
```

## Limitations (read before showing anyone)

- **Acne: side-view training, frontal use.** ACNE04 is three-quarter / side clinical photography with a chin rest. The app
  scans frontal selfies. Height-based scaling removes the size mismatch, but detection quality on frontal phone selfies
  has not been measured (no frontal acne set was available). Expect lower recall than the table above.
- **Skin tone / population:** ACNE04 was collected in China and FFHQ is Flickr-sourced and skews light. Neither model has been
  evaluated on Fitzpatrick IV-VI or South Asian faces, where lesion contrast and shadows differ. Treat results as a demo.
  The fix is a consented, locally collected, dermatologist-labelled set.
- Acne counts follow Acne04-v2's (generous) labelling, not a clinical grade; this is a wellness indicator, not a diagnosis.
- Wrinkle inference is the slowest step (several seconds on CPU); `faceWidth` in `wrinkle.json` trades speed for detail.
- Both datasets are non-commercial; a product needs its own data.
