#!/bin/sh
set -eu
download_model() {
  for file in config.json generation_config.json tokenizer.json tokenizer_config.json onnx/model_q4.onnx; do
    target=".poc-models/$1/$file"
    if [ ! -s "$target" ]; then
      mkdir -p "$(dirname "$target")"
      echo "$target"
      curl --retry 3 -fsSL "https://huggingface.co/$1/resolve/$2/$file" -o "$target.part"
      mv "$target.part" "$target"
    fi
  done
}
download_model onnx-community/Qwen2.5-0.5B-Instruct 22942cb7d7ba4cc81bb4673549ca4d4614469b5e
download_model HuggingFaceTB/SmolLM2-360M-Instruct a10cc1512eabd3dde888204e902eca88bddb4951
shasum -a 256 -c <<'HASHES'
a4ffda96e65beafc6f6cef0cbcf9fdc1cbdd79c230906bf3897d190547c7a596  .poc-models/HuggingFaceTB/SmolLM2-360M-Instruct/onnx/model_q4.onnx
09235a3b1c135cd04ef570e5053b5c079e028078a2cc5f76ba6a251e91bf3296  .poc-models/onnx-community/Qwen2.5-0.5B-Instruct/onnx/model_q4.onnx
HASHES
