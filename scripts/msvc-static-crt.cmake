if(DEFINED ENV{MOTION_BASE_TOOLCHAIN})
  include("$ENV{MOTION_BASE_TOOLCHAIN}")
endif()
# Match the MSVC Rust target's +crt-static setting in the bundled raylib.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded" CACHE STRING "" FORCE)
