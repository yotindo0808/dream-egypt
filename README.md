# 夢到我在埃及

結合實體機票與互動網頁的 2027 新年禮物，正式出發日期為 2027 年 1 月 20 日：掃描機票上的 QR Code，走完一趟虛構的埃及入境審查，最後拿到一張穿著團服、站在金字塔前的旅行紀念照。

- 完整規格：[PROJECT.md](PROJECT.md)
- 素材規格：[DESIGN.md](DESIGN.md)
- 進度與交接：[TASKS.md](TASKS.md)

## 在電腦上執行

相機只能在 HTTPS 或 localhost 下使用，所以不能直接雙擊 index.html，要開一個本機伺服器：

```
npx http-server -p 8080
```

然後開啟 `http://localhost:8080/?t=K7Q2`。

## 第三方元件

- `vendor/mediapipe/`：Google MediaPipe Tasks Vision 1.2.3（Apache License 2.0）
- `vendor/models/selfie_multiclass_256x256.tflite`：MediaPipe 多類別人像分割模型，授權見官方 model card

本網站為私人新年禮物用的虛構互動體驗，非任何政府機關或航空公司。
