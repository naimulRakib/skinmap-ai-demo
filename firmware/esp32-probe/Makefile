# Host-side tests: no board, no PlatformIO.   make test
CXX ?= c++
CXXFLAGS ?= -std=c++17 -Wall -Wextra -Werror -O1 -I include

build/test_native: test/test_native.cpp src/packet.cpp src/optics.cpp src/packet.h src/optics.h include/protocol_gen.h test/golden_gen.h
	@mkdir -p build
	$(CXX) $(CXXFLAGS) test/test_native.cpp src/packet.cpp src/optics.cpp -o $@

test: build/test_native
	./build/test_native

clean:
	rm -rf build
.PHONY: test clean
