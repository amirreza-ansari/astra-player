#include <ReactCommon/BindingsInstallerHolder.h>
#include <jsi/jsi.h>
#include <array>
#include <cstring>
#include <mutex>

using namespace facebook;

namespace {
using Frame = std::array<float, 48 + 256 + 1>;
Frame buffers[2]{};
std::mutex guard;
int front = 0;

class FrameReader final : public jsi::HostObject {
 public:
  jsi::Value get(jsi::Runtime &runtime, const jsi::PropNameID &name) override {
    if (name.utf8(runtime) != "read") return jsi::Value::undefined();
    return jsi::Function::createFromHostFunction(
        runtime, name, 1,
        [](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *args, size_t count) {
          if (count != 1 || !args[0].isObject()) return jsi::Value(false);
          auto target = args[0].asObject(runtime);
          if (!target.isArrayBuffer(runtime)) return jsi::Value(false);
          auto buffer = target.getArrayBuffer(runtime);
          if (buffer.size(runtime) != sizeof(Frame)) return jsi::Value(false);
          auto *data = buffer.data(runtime);
          std::unique_lock lock(guard, std::try_to_lock);
          if (!lock) return jsi::Value(false);
          std::memcpy(data, buffers[front].data(), sizeof(Frame));
          return jsi::Value(true);
        });
  }
};
}

extern "C" JNIEXPORT jobject JNICALL
Java_com_astra_offlineplayer_dsp_VisualizerModule_getBindingsInstaller(JNIEnv *, jobject) {
  return react::BindingsInstallerHolder::newObjectCxxArgs(
      [](jsi::Runtime &runtime, const std::shared_ptr<react::CallInvoker> &) {
        runtime.global().setProperty(runtime, "__astraVisualizer",
            jsi::Object::createFromHostObject(runtime, std::make_shared<FrameReader>()));
      }).release();
}

extern "C" JNIEXPORT void JNICALL
Java_com_astra_offlineplayer_dsp_VisualizerModule_publish(JNIEnv *env, jobject, jfloatArray values) {
  const auto length = env->GetArrayLength(values);
  if (length != static_cast<jsize>(buffers[0].size())) return;
  std::lock_guard lock(guard);
  const int back = 1 - front;
  env->GetFloatArrayRegion(values, 0, length, buffers[back].data());
  front = back;
}
