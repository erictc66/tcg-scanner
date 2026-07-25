import React, { useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [croppedImage, setCroppedImage] = useState(null);
  
  // 狀態控制：辨識中、辨識結果
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [cardResult, setCardResult] = useState(null);

  // 1. 開啟鏡頭
  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("你的瀏覽器不支援相機，請確保使用 HTTPS 網址！");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsCameraActive(true);
      }
    } catch (err) {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          setIsCameraActive(true);
        }
      } catch (fallbackErr) {
        alert("無法取得相機權限，請檢查網址旁的鎖頭權限設定。");
      }
    }
  };

  // 2. 拍攝並自動裁切框框區域
  const captureCard = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;

    const frameWidth = videoWidth * 0.75;
    const frameHeight = frameWidth * (88 / 63);
    const startX = (videoWidth - frameWidth) / 2;
    const startY = (videoHeight - frameHeight) / 2;

    canvas.width = frameWidth;
    canvas.height = frameHeight;

    ctx.drawImage(
      video,
      startX, startY, frameWidth, frameHeight,
      0, 0, frameWidth, frameHeight
    );

    const base64Image = canvas.toDataURL('image/jpeg', 0.9);
    setCroppedImage(base64Image);
  };

  // 3. 核心：執行 OCR 辨識並 Call Pokémon TCG API
  const identifyCard = async () => {
    if (!croppedImage) return;

    setLoading(true);
    setLoadingStatus('正在讀取卡牌文字 (OCR)...');

    try {
      // 3.1 啟動前端 OCR
      const worker = await createWorker('eng');
      const { data: { text } } = await worker.recognize(croppedImage);
      await worker.terminate();

      console.log('OCR 讀取到的原始文字:', text);
      setLoadingStatus('正在查詢 Pokémon API...');

      // 3.2 用 Regex 正則表達式抓取卡號 (例如 008/182, 151/197 等格式)
      const numberMatch = text.match(/(\d{3}\/\d{3}|\d{3}\/\d{2})/);
      
      let query = '';
      if (numberMatch) {
        const cardNumber = numberMatch[0].split('/')[0];
        query = `number:${cardNumber}`;
      } else {
        // 若找不到卡號，挑選長度大於 3 的單詞作為卡名搜尋備案
        const words = text.split(/\s+/).filter(w => w.length > 3 && /^[a-zA-Z]+$/.test(w));
        query = words.length > 0 ? `name:"${words[0]}"` : 'name:"Charizard"';
      }

      // 3.3 呼叫開放的 Pokémon TCG API
      const res = await fetch(`https://api.pokemontcg.io/v2/cards?q=${query}&pageSize=1`);
      const apiData = await res.json();

      if (apiData.data && apiData.data.length > 0) {
        setCardResult(apiData.data[0]);
      } else {
        alert('未能精確匹配卡牌，請嘗試將角度放正重拍！');
      }
    } catch (err) {
      console.error(err);
      alert('辨識失敗，請稍後重試。');
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  return (
    <div className="relative w-full h-screen bg-black text-white overflow-hidden flex flex-col justify-between">
      
      {/* 頂部標題列 */}
      <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/80 to-transparent p-4 text-center">
        <h1 className="text-lg font-bold tracking-wide">TCG 卡牌 AI 掃描器</h1>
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

        {/* 對準框 */}
        {isCameraActive && (
          <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
            <div className="relative w-[75%] max-w-[320px] aspect-[63/88] rounded-2xl border-2 border-yellow-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex flex-col justify-between p-3">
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
            className="w-20 h-20 rounded-full border-4 border-white bg-red-600 active:bg-red-700 flex items-center justify-center shadow-2xl active:scale-90 transition"
          >
            <div className="w-16 h-16 rounded-full border-2 border-black/20" />
          </button>
        )}
      </div>

      {/* 1. 截圖確認 Modal */}
      {croppedImage && !cardResult && (
        <div className="absolute inset-0 z-30 bg-black/90 flex flex-col items-center justify-center p-6">
          <h2 className="text-md font-bold mb-3 text-yellow-400">已擷取卡牌影像</h2>
          <img
            src={croppedImage}
            alt="Cropped Card"
            className="w-52 rounded-xl border-2 border-white/20 shadow-2xl mb-6"
          />
          
          {loading ? (
            <div className="flex flex-col items-center gap-2">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm text-gray-300 animate-pulse">{loadingStatus}</p>
            </div>
          ) : (
            <div className="flex gap-4">
              <button
                onClick={() => setCroppedImage(null)}
                className="bg-gray-700 text-white px-5 py-2.5 rounded-lg text-sm font-medium"
              >
                重新拍攝
              </button>
              <button
                onClick={identifyCard}
                className="bg-green-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold"
              >
                辨識卡牌
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. API 查詢結果顯示 Modal */}
      {cardResult && (
        <div className="absolute inset-0 z-40 bg-black/95 flex flex-col items-center justify-center p-6 overflow-y-auto">
          <div className="w-full max-w-sm bg-gray-900 border border-gray-800 rounded-2xl p-5 flex flex-col items-center shadow-2xl">
            <span className="text-xs text-green-400 font-semibold mb-2">✓ 成功辨識卡牌</span>
            <img
              src={cardResult.images.large}
              alt={cardResult.name}
              className="w-48 rounded-xl shadow-xl mb-4 border border-white/10"
            />
            <h2 className="text-xl font-bold text-white text-center">{cardResult.name}</h2>
            <p className="text-xs text-gray-400 mt-1">
              {cardResult.set.name} • #{cardResult.number}/{cardResult.set.total}
            </p>
            
            <div className="w-full bg-gray-800/80 rounded-xl p-3 mt-4 flex justify-between items-center">
              <span className="text-xs text-gray-300">稀有度:</span>
              <span className="text-xs text-yellow-400 font-bold">{cardResult.rarity || 'Normal'}</span>
            </div>

            {cardResult.tcgplayer?.prices && (
              <div className="w-full bg-green-950/40 border border-green-800/50 rounded-xl p-3 mt-2 flex justify-between items-center">
                <span className="text-xs text-green-300">TCGPlayer 市價:</span>
                <span className="text-lg font-extrabold text-green-400">
                  ${Object.values(cardResult.tcgplayer.prices)[0]?.market || 'N/A'} USD
                </span>
              </div>
            )}

            <button
              onClick={() => {
                setCardResult(null);
                setCroppedImage(null);
              }}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl mt-5 shadow-lg"
            >
              繼續掃描下一張
            </button>
          </div>
        </div>
      )}

    </div>
  );
}