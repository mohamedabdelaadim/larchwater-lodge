"""Photo -> relative inverse depth (Depth Anything V2 Small, Apache-2.0). usage: depth.py photo.jpg model.onnx out.npy preview.jpg"""
import sys, numpy as np, onnxruntime as ort
from PIL import Image
photo, model, out, prev = sys.argv[1:]
im = Image.open(photo).convert('RGB')
W = 1036; H = round(W * im.height / im.width / 14) * 14
x = (np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
o = ort.SessionOptions(); o.intra_op_num_threads = 8
s = ort.InferenceSession(model, o, providers=['CPUExecutionProvider'])
d = s.run(None, {s.get_inputs()[0].name: x.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
np.save(out, d); print(d.shape, d.min(), d.max())
Image.fromarray(np.uint8(255 * (d - d.min()) / np.ptp(d))).save(prev)
