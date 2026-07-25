import React, { useRef, useState, useEffect } from 'react';

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [croppedImage, setCroppedImage] = useState(null);
  const [loading, setLoading] = useState(false);

  // 1. 啟動相機 (後置鏡頭)
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: "environment" }, // 強制選用後置鏡頭
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsCameraActive(true);
      }
    } catch (err) {
      // 降級方案：如果裝置不支援指定 environment，嘗試一般開鏡頭
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          setIsCameraActive(true);
        }
      } catch (fallbackErr) {
        alert("無法開啟相機，請確保已授權鏡頭權限。");
      }
    }
  };

  // 2. 拍攝並自動「精確裁切」框框內的卡牌區域
  const captureCard = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    setLoading(true);

    const ctx = canvas.getContext('2d');
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;

    // 計算對準框在真實 Video Stream 中的相對座標 (63:88 比例)
    const frameWidth = videoWidth * 0.75; // 佔畫面 75% 寬度
    const frameHeight = frameWidth * (88 / 63); // 依卡牌比例算出高度
    const startX = (videoWidth - frameWidth) / 2;
    const startY = (videoHeight - frameHeight) / 2;

    // 設定 Canvas 尺寸為裁切後的尺寸
    canvas.width = frameWidth;
    canvas.height = frameHeight;

    // 將 Video 框框內的區域 Draw 到 Canvas 上
    ctx.drawImage(
      video,
      startX, startY, frameWidth, frameHeight, // 來源位置與大小
      0, 0, frameWidth, frameHeight             // 目標 Canvas 位置與大小
    );

    // 取得裁切後的圖片 Base64 (可用於 API 送出)
    const base64Image = canvas.toDataURL('image/jpeg', 0.9);
    setCroppedImage(base64Image);
    setLoading(false);
  };

  return (
    <div className="relative w-full h-screen bg-black text-white overflow-hidden flex flex-col justify-between">
      
      {/* 頂部標題列 */}
      <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/80 to-transparent p-4 text-center">
        <h1 className="text-lg font-bold tracking-wide">TCG 卡牌掃描器</h1>
        <p className="text-xs text-gray-300">將卡牌對準中央框線以進行對焦</p>
      </div>

      {/* 相機視訊區域 */}
      <div className="relative w-full h-full flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* --- 半透明黑底 + 中央挖空對準框 --- */}
        {isCameraActive && (
          <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
            {/* 63:88 標準卡牌比例框 */}
            <div className="relative w-[75%] max-w-[320px] aspect-[63/88] rounded-2xl border-2 border-yellow-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex flex-col justify-between p-3">
              {/* 四個角落的 L 型視覺標籤 */}
              <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-yellow-400 rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-yellow-400 rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-yellow-400 rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-yellow-400 rounded-br-lg" />
              
              <span className="text-[10px] text-yellow-300 font-mono tracking-wider self-center bg-black/60 px-2 py-0.5 rounded">
                STANDARD CARD SIZE (63x88mm)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 隱藏的 Canvas 用於裁切圖片 */}
      <canvas ref={canvasRef} className="hidden" />

      {/* 底部控制區 */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-6 flex flex-col items-center gap-4">
        {!isCameraActive ? (
          <button
            onClick={startCamera}
            className="w-full max-w-xs bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 rounded-xl shadow-lg active:scale-95 transition"
          >
            開啟相機
          </button>
        ) : (
          <button
            onClick={captureCard}
            disabled={loading}
            className="w-20 h-20 rounded-full border-4 border-white bg-red-600 active:bg-red-700 flex items-center justify-center shadow-2xl active:scale-90 transition"
          >
            <div className="w-16 h-16 rounded-full border-2 border-black/20" />
          </button>
        )}
      </div>

      {/* 拍攝成果預覽 Modal */}
      {croppedImage && (
        <div className="absolute inset-0 z-30 bg-black/90 flex flex-col items-center justify-center p-6">
          <h2 className="text-md font-bold mb-3 text-green-400">已自動裁切卡牌區域：</h2>
          <img
            src={croppedImage}
            alt="Cropped Card"
            className="w-56 rounded-xl border-2 border-white/20 shadow-2xl mb-6"
          />
          <div className="flex gap-4">
            <button
              onClick={() => setCroppedImage(null)}
              className="bg-gray-700 text-white px-6 py-2.5 rounded-lg text-sm font-medium"
            >
              重新拍攝
            </button>
            <button
              onClick={() => alert("準備送出至 OCR / API 搜尋！")}
              className="bg-green-600 text-white px-6 py-2.5 rounded-lg text-sm font-bold"
            >
              辨識卡牌
            </button>
          </div>
        </div>
      )}
    </div>
  );
}