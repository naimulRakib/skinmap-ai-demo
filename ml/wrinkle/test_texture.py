import hashlib

import numpy as np

from wrinkle.texture import texture_map, to_model_input


def test_texture_map_matches_the_service_implementation():
    # the same hash is asserted in services/vision/tests/test_learned_models.py against the service's own copy
    img = np.random.RandomState(0).randint(0, 256, (64, 48, 3), dtype=np.uint8)
    assert hashlib.sha1(texture_map(img).tobytes()).hexdigest() == "bb10979e8a873dfc0c23d0d46bcf6c37aef847c2"


def test_model_input_layout_is_rgb_then_texture_in_minus_one_to_one():
    bgr = np.zeros((4, 4, 3), np.uint8); bgr[..., 0] = 255          # pure blue in BGR
    tex = np.full((4, 4), 255, np.uint8)
    x = to_model_input(bgr, tex)
    assert x.shape == (1, 4, 4, 4)
    assert x[0, 0].max() == -1.0 and x[0, 2].min() == 1.0           # R channel empty, B channel full (RGB order)
    assert x[0, 3].min() == 1.0
