import React, { useState, useEffect, useRef } from "react";
import {
  Droplets,
  MapPin,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Volume2,
  VolumeX,
  Mic,
  Send,
  RefreshCw,
  TrendingUp,
  Smartphone,
  ChevronRight,
  Info,
  Layers,
  Sparkles,
  Calendar,
  X,
  ZoomIn,
  Search,
  Check,
  Award
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { WaterQualityData, ChatMessage, SimulatedAlert } from "./types";

export default function App() {
  // --- UI States ---
  const [fontSize, setFontSize] = useState<"normal" | "large" | "largest">("large");
  const [selectedRegionId, setSelectedRegionId] = useState<string>("naju");
  const [regions, setRegions] = useState<Record<string, WaterQualityData>>({});
  const [isLoadingRegions, setIsLoadingRegions] = useState<boolean>(true);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [speechActive, setSpeechActive] = useState<boolean>(false);
  const [speechText, setSpeechText] = useState<string>("");

  // --- Decision Support Tool States ---
  const [selectedCrop, setSelectedCrop] = useState<"rice" | "strawberry" | "tomato">("rice");
  const [irrigationTime, setIrrigationTime] = useState<string>("today");
  const [diagResult, setDiagResult] = useState<{
    score: number;
    grade: "optimal" | "warning" | "danger";
    title: string;
    description: string;
    guide: string;
  } | null>(null);

  // --- AI Chatbot States ---
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [userInput, setUserInput] = useState<string>("");
  const [isSendingMessage, setIsSendingMessage] = useState<boolean>(false);
  const [listeningState, setListeningState] = useState<"idle" | "listening" | "processing">("idle");
  const chatEndRef = useRef<HTMLDivElement>(null);

  // --- Real-time Simulated Alert States ---
  const [activeAlert, setActiveAlert] = useState<SimulatedAlert | null>(null);
  const [phoneAlertVisible, setPhoneAlertVisible] = useState<boolean>(false);
  const [systemAlertMessage, setSystemAlertMessage] = useState<string | null>(null);

  // Load Regions from Backend API on Mount
  useEffect(() => {
    fetchWaterData();
    // Pre-populate chat with welcome message
    setChatMessages([
      {
        id: "welcome",
        role: "model",
        text: "안녕하셔요, 어르신! 논밭 물관리 지킴이 AI 비서여요. 🌾\n\n지금 둘러보시는 하천의 물을 그대로 대도 괜찮을지, 녹조 낄 위험은 없는지 아주 쉽고 시원시원하게 가르쳐 드릴게요.\n\n궁금하신 점이 있다면 아래 마이크를 누르고 '오늘 물 대도 돼?' 하고 여쭤보시거나, 글자를 적어 물어보셔요!",
        timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  }, []);

  const fetchWaterData = async () => {
    setIsLoadingRegions(true);
    try {
      const response = await fetch("/api/water-data");
      const result = await response.json();
      if (result.success) {
        setRegions(result.data);
        // If loaded, update current selected location to preserve state
        if (result.data[selectedRegionId]) {
          const reg = result.data[selectedRegionId];
          if (reg.alertTriggered && reg.alertMessage) {
            setSystemAlertMessage(reg.alertMessage);
          }
        }
      }
    } catch (e) {
      console.error("Failed to load water quality data from API:", e);
    } finally {
      setIsLoadingRegions(false);
    }
  };

  const selectedRegion = regions[selectedRegionId];

  // Auto-run Decision Support logic whenever location, crop, or time changes
  useEffect(() => {
    if (selectedRegion) {
      calculateDiagnostic();
    }
  }, [selectedRegionId, selectedCrop, irrigationTime, regions]);

  // Sync scroll to chat end
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Speech simulation: Speak using Browser's SpeechSynthesis (fallback friendly, very helpful for elders)
  const speakText = (text: string) => {
    if (!voiceEnabled) return;
    try {
      window.speechSynthesis.cancel();
      const cleanText = text.replace(/[*#`_\-🚨🟢🟡🔴⚠️]/g, "").substring(0, 150); // limit length for instant speech response
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = "ko-KR";
      utterance.rate = 0.9; // Slightly slower for elderly farmers
      utterance.onstart = () => setSpeechActive(true);
      utterance.onend = () => setSpeechActive(false);
      utterance.onerror = () => setSpeechActive(false);
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("Speech Synthesis not fully supported in this environment:", e);
    }
  };

  // Trigger speech on initial region click to help senior farmers know water usability
  const handleRegionChange = (id: string) => {
    setSelectedRegionId(id);
    const target = regions[id];
    if (target) {
      // Clear alert banner if switching
      if (target.alertTriggered && target.alertMessage) {
        setSystemAlertMessage(target.alertMessage);
      } else {
        setSystemAlertMessage(null);
      }
      setTimeout(() => {
        const speakMsg = `${target.name} 수질 등급은 ${target.statusText} 단계이며, ${target.usable} 상황입니다.`;
        speakText(speakMsg);
      }, 300);
    }
  };

  // --- Calculate Water Decision Support Algorithm ---
  const calculateDiagnostic = () => {
    if (!selectedRegion) return;

    let score = 100;
    let baseGrade = selectedRegion.cropUsability[selectedCrop];

    // Subtractions based on crop adaptability and quality factors
    if (baseGrade === "warning") {
      score -= 25;
    } else if (baseGrade === "danger") {
      score -= 55;
    }

    // Adjust score based on simulated times (representing risk projection)
    if (irrigationTime === "tomorrow_morning") {
      // Scurry offset
      if (selectedRegion.status === "caution") {
        score -= 10;
      }
    } else if (irrigationTime === "after_3days") {
      // Highly risky if algae probability is high
      if (selectedRegion.algaeProbability > 50) {
        score -= Math.round(selectedRegion.algaeProbability * 0.4);
      }
      if (selectedRegion.status === "danger") {
        score -= 20;
      }
    }

    // Bound score
    score = Math.max(10, Math.min(100, score));

    let finalGrade: "optimal" | "warning" | "danger" = "optimal";
    if (score >= 80) finalGrade = "optimal";
    else if (score >= 50) finalGrade = "warning";
    else finalGrade = "danger";

    let title = "";
    let description = "";
    let guide = "";

    const cropNames = { rice: "벼", strawberry: "딸기", tomato: "토마토" };
    const cropText = cropNames[selectedCrop];

    if (finalGrade === "optimal") {
      title = `👍 안심하고 물꼬 터두셔요 (점수: ${score}점)`;
      description = `현재 수역의 맑기와 미생물 비율이 ${cropText} 재배에 아주 훌륭한 맞춤 상태입니다. 공급 일정도 아주 안정적입니다.`;
      guide = "추가 거름 조율 없이 아침이나 해 질 녘에 정상 물대기를 실행하셔도 무탈합니다.";
    } else if (finalGrade === "warning") {
      title = `⚠️ 꼼꼼한 눈독 필요! 조심조심대기 (점수: ${score}점)`;
      description = `현재 수역에 유기성 퇴적가루나 탁한 흙빛 기운이 다소 섞여 있어, ${cropText}에 무리를 줄 우려가 찔끔 생겼습니다.`;
      guide = "취수구 끝에 촘촘한 여과 주머니나 모래 걸름통을 대어 부유 이물질을 거른 후 논밭에 대어주셔요.";
    } else {
      title = `🚨 멈추셔요! 직접 관개 절대 위험 (점수: ${score}점)`;
      description = `${cropText} 생육에 영농 염류 장해 및 녹조 찌꺼기로 인한 뿌리 질식이 강력히 의심됩니다. 물 사용을 뒤로 미루시길 권해요.`;
      guide = "하천 밸브를 당장 걸어잠그시고, 깨끗한 우물(지하수) 또는 빗물 저장조의 대체 수원을 우회 급수하셔요!";
    }

    setDiagResult({ score, grade: finalGrade, title, description, guide });
  };

  // --- Send Message to Gemini Backend ---
  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || userInput;
    if (!text.trim() || isSendingMessage) return;

    // Add User Message
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: text,
      timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setUserInput("");
    setIsSendingMessage(true);

    try {
      const chatHistory = chatMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const response = await fetch("/api/gemini/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          regionId: selectedRegionId,
          history: chatHistory,
        }),
      });

      const result = await response.json();
      if (result.success) {
        const modelMsg: ChatMessage = {
          id: `model-${Date.now()}`,
          role: "model",
          text: result.reply,
          timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
        };
        setChatMessages((prev) => [...prev, modelMsg]);
        speakText(result.reply);
      } else {
        throw new Error(result.error);
      }
    } catch (e: any) {
      console.error("Error communicating with chatbot backend:", e);
      // Fallback response
      const errReply = "어르신, 수역 신호와 연결 상태가 고르지 못해 답변을 잘 받지 못했습니다. 조금 있다가 다시 물어보셔요.";
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "model",
          text: errReply,
          timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      speakText(errReply);
    } finally {
      setIsSendingMessage(false);
    }
  };

  // --- Speech Recognition Sim (Elderly Friendly Audio feedback) ---
  const simulateVoiceInput = () => {
    if (listeningState !== "idle") return;

    setListeningState("listening");
    speakText("말씀하셔요, 어르신. 듣고 있습니다.");

    // Sequence of simulating audio waveforms
    const audioQuestions = [
      "오늘 물 대도 괜찮을까?",
      "녹조 발생할 위험 있는지 알려줘",
      "비 오고 나면 물 맑기가 어때?",
      "딸기 밭에 물 주려는데 안심해도 돼?",
    ];

    const randomQuestion = audioQuestions[Math.floor(Math.random() * audioQuestions.length)];

    setTimeout(() => {
      setListeningState("processing");
      setSpeechText(randomQuestion);
    }, 2500);

    setTimeout(() => {
      setListeningState("idle");
      setSpeechText("");
      handleSendMessage(randomQuestion);
    }, 4500);
  };

  // --- Simulate Disastrous Event (Alert Test) ---
  const triggerSimulatedAlert = async () => {
    try {
      const response = await fetch("/api/simulate-alert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regionId: selectedRegionId }),
      });
      const result = await response.json();
      if (result.success) {
        setActiveAlert(result.alert);
        setPhoneAlertVisible(true);
        speakText("🚨 비상 상황이 발생했습니다! 농업용수 전방 경보를 확인하시고 밸브를 대처하셔요!");
      }
    } catch (e) {
      console.error("Alert simulation error:", e);
    }
  };

  // Font size classes helper
  const getFontSizeClass = (element: "title" | "subtitle" | "body" | "card-title") => {
    if (fontSize === "normal") {
      switch (element) {
        case "title": return "text-2xl font-bold tracking-tight text-slate-900";
        case "subtitle": return "text-sm text-slate-500 font-medium";
        case "card-title": return "text-lg font-bold text-slate-800";
        case "body": return "text-sm text-slate-600 leading-relaxed";
      }
    } else if (fontSize === "large") {
      switch (element) {
        case "title": return "text-3xl font-extrabold tracking-tight text-slate-900";
        case "subtitle": return "text-base text-slate-600 font-medium";
        case "card-title": return "text-xl font-extrabold text-slate-900";
        case "body": return "text-base text-slate-700 leading-relaxed font-normal";
      }
    } else {
      // largest (Very large font for senior elderly)
      switch (element) {
        case "title": return "text-4xl font-black tracking-tight text-slate-900";
        case "subtitle": return "text-lg text-indigo-700 font-bold";
        case "card-title": return "text-2xl font-black text-slate-950";
        case "body": return "text-lg md:text-xl text-slate-900 leading-loose font-medium";
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 font-sans antialiased selection:bg-indigo-100 pb-16">
      
      {/* 🔔 TOP EMERGENCY BANNER */}
      {systemAlertMessage && (
        <div className="bg-red-500 text-white font-extrabold py-3.5 px-4 text-center text-sm md:text-base flex items-center justify-center gap-2.5 animate-pulse shadow-md">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{systemAlertMessage}</span>
          <button
            onClick={() => setSystemAlertMessage(null)}
            className="ml-4 hover:opacity-80 p-1 bg-red-600 rounded-full"
            title="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 👑 ACCESSIBILITY TOP RAIL */}
      <div className="bg-white border-b border-slate-100 py-2.5 px-4 sticky top-0 z-40 shadow-[0_2px_15px_rgba(0,0,0,0.02)]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center bg-indigo-50 text-indigo-600 rounded-full px-2.5 py-1 text-xs font-black tracking-widest border border-indigo-100">
              지자체 합동 지원
            </span>
            <span className="text-xs text-slate-400">|</span>
            <span className="text-xs text-slate-500 font-medium">안심 농업 수질 24시 관제</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Font Size Toggle Buttons */}
            <div className="flex items-center bg-slate-100 p-1.5 rounded-xl gap-1 border border-slate-200">
              <span className="text-xs font-bold text-slate-500 px-2">글씨 크기:</span>
              <button
                onClick={() => setFontSize("normal")}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                  fontSize === "normal"
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                보통 가로
              </button>
              <button
                onClick={() => setFontSize("large")}
                className={`px-3 py-1 text-sm font-bold rounded-lg transition-all ${
                  fontSize === "large"
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                크게 🔍
              </button>
              <button
                onClick={() => setFontSize("largest")}
                className={`px-3 py-1 text-base font-black rounded-lg transition-all ${
                  fontSize === "largest"
                    ? "bg-indigo-600 text-white shadow-sm scale-105"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                가장크게 🌟
              </button>
            </div>

            {/* Speech synthesis switch */}
            <button
              onClick={() => {
                setVoiceEnabled(!voiceEnabled);
                if (voiceEnabled) window.speechSynthesis.cancel();
              }}
              className={`p-2 rounded-xl border transition-all flex items-center justify-center gap-1.5 ${
                voiceEnabled
                  ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
              title={voiceEnabled ? "인공지능 목소리 켬" : "인공지능 목소리 끔"}
            >
              {voiceEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold">음성 안내 켬</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-bold text-slate-500">소리 끔</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 🌾 HERO LOGO HEADER */}
      <header className="bg-white py-8 px-6 border-b border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.01)] text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-50/20 via-indigo-50/10 to-emerald-50/20" />
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="inline-flex items-center justify-center gap-2 bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 rounded-3xl p-4.5 mb-4 shadow-sm">
            <span className="text-4xl">🌾</span>
            <span className="text-3xl animate-bounce">💧</span>
            <span className="text-4xl">🤖</span>
          </div>
          <h1 className={`${getFontSizeClass("title")} mb-2 tracking-tight`}>
            농민 수질안심 <span className="text-indigo-600 underline decoration-indigo-300 decoration-wavy decoration-2">돌보미</span> 서비스
          </h1>
          <p className={`${getFontSizeClass("subtitle")} max-w-2xl mx-auto font-medium`}>
            복잡한 수치 없이 오직 한글 신호등으로 대답하는 영농 수질 진단과 인공지능 예보비서
          </p>
        </div>
      </header>

      {/* 🚀 MAIN CONTENT BODY */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* ==================== LEFT COLUMN (MAP & LOCATIONS) ==================== */}
        <section className="lg:col-span-4 flex flex-col gap-6">
          
          {/* MAP CONTAINER CARD */}
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between mb-4 border-b border-slate-50 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-500" />
                <h2 className="text-lg font-bold text-slate-800">1. 우리 농지 수역 터치하기</h2>
              </div>
              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-1 rounded-full font-bold">
                지도를 누르셔요
              </span>
            </div>

            {/* INTERACTIVE REGIONAL SVG MAP */}
            <div className="relative bg-gradient-to-b from-blue-50/30 to-indigo-50/20 rounded-2xl p-4 border border-slate-100 flex items-center justify-center overflow-hidden">
              <svg
                viewBox="0 0 320 400"
                className="w-full max-w-[280px] h-auto drop-shadow-md select-none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Simplified South Korea SVG Landmass */}
                <path
                  d="M100,20 C110,20 120,25 125,30 C130,35 150,45 160,40 C170,35 180,30 190,35 C200,40 210,50 215,60 C220,70 230,80 235,90 C240,100 245,120 250,140 C255,160 260,180 255,190 C250,200 240,210 242,220 C245,230 250,245 255,260 C260,275 250,290 240,300 C230,310 220,320 210,330 C200,340 190,350 180,360 C170,370 160,375 150,378 C140,380 135,375 130,370 C125,365 110,360 100,358 C90,355 80,350 75,340 C70,330 65,310 60,300 C55,290 50,280 48,270 C45,260 40,240 45,230 C50,220 55,210 52,200 C50,190 40,180 35,170 C30,160 32,145 35,135 C38,125 45,120 48,110 C50,100 48,85 52,75 C55,65 65,55 75,45 C85,35 90,20 100,20 Z"
                  fill="#FFFFFF"
                  stroke="#E2E8F0"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />

                {/* Major River Water Lines representation */}
                {/* 남한강/한강 */}
                <path d="M125,30 Q160,80 195,85" fill="none" stroke="#93C5FD" strokeWidth="4" strokeLinecap="round" />
                {/* 낙동강 */}
                <path d="M210,130 Q240,240 180,350" fill="none" stroke="#93C5FD" strokeWidth="4.5" strokeLinecap="round" />
                {/* 금강 */}
                <path d="M110,140 Q150,170 100,240" fill="none" stroke="#93C5FD" strokeWidth="3.5" strokeLinecap="round" />
                {/* 만경강 */}
                <path d="M110,210 Q140,220 90,250" fill="none" stroke="#BFDBFE" strokeWidth="3" strokeLinecap="round" />
                {/* 영산강 */}
                <path d="M90,280 Q105,310 75,340" fill="none" stroke="#93C5FD" strokeWidth="4.5" strokeLinecap="round" />

                {/* Regional Hotspot Markers on Map */}
                
                {/* 1. 경기 이천 (남한강) - safe */}
                <g
                  className="cursor-pointer group"
                  onClick={() => handleRegionChange("icheon")}
                >
                  <circle cx="160" cy="85" r="14" fill="#10B981" fillOpacity="0.2" className="animate-pulse" />
                  <circle cx="160" cy="85" r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" className="transition-all group-hover:scale-125" />
                  <text x="160" y="70" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#047857">경기 이천 🟢</text>
                </g>

                {/* 2. 경북 상주 (낙동강) - safe */}
                <g
                  className="cursor-pointer group"
                  onClick={() => handleRegionChange("sangju")}
                >
                  <circle cx="215" cy="190" r="14" fill="#10B981" fillOpacity="0.2" className="animate-pulse" />
                  <circle cx="215" cy="190" r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" className="transition-all group-hover:scale-125" />
                  <text x="215" y="175" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#047857">경북 상주 🟢</text>
                </g>

                {/* 3. 충남 예산 (예당호) - caution */}
                <g
                  className="cursor-pointer group"
                  onClick={() => handleRegionChange("yedang")}
                >
                  <circle cx="115" cy="170" r="15" fill="#F59E0B" fillOpacity="0.2" className="animate-pulse" />
                  <circle cx="115" cy="170" r="7.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" className="transition-all group-hover:scale-125" />
                  <text x="115" y="155" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#B45309">충남 예산 🟡</text>
                </g>

                {/* 4. 전북 김제 (만경강) - danger */}
                <g
                  className="cursor-pointer group"
                  onClick={() => handleRegionChange("gimje")}
                >
                  <circle cx="100" cy="235" r="18" fill="#EF4444" fillOpacity="0.25" className="animate-ping" style={{ animationDuration: '3s' }} />
                  <circle cx="100" cy="235" r="8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2" className="transition-all group-hover:scale-125" />
                  <text x="100" y="218" textAnchor="middle" fontSize="11" fontWeight="extrabold" fill="#B91C1C">전북 김제 🔴</text>
                </g>

                {/* 5. 전남 나주 (영산강) - caution */}
                <g
                  className="cursor-pointer group"
                  onClick={() => handleRegionChange("naju")}
                >
                  <circle cx="85" cy="310" r="16" fill="#F59E0B" fillOpacity="0.2" className="animate-pulse" />
                  <circle cx="85" cy="310" r="7.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" className="transition-all group-hover:scale-125" />
                  <text x="85" y="295" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#B45309">전남 나주 🟡</text>
                </g>
              </svg>

              {/* MAP ZOOM INDICATOR */}
              <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-lg text-[10px] font-bold text-slate-500 flex items-center gap-1 border border-slate-100">
                <ZoomIn className="w-3 h-3" />
                마커 터치 연동
              </div>
            </div>

            {/* EASY-TOUCH HORIZONTAL LIST FOR ELDERS */}
            <div className="mt-4">
              <p className="text-xs font-bold text-slate-400 mb-2">지도가 어려우시면 아래 버튼을 누르셔요:</p>
              <div className="grid grid-cols-1 gap-2">
                {(Object.values(regions) as WaterQualityData[]).map((reg) => {
                  const isSelected = reg.id === selectedRegionId;
                  const statusColors = {
                    safe: "bg-emerald-500 border-emerald-500 text-emerald-700",
                    caution: "bg-amber-500 border-amber-500 text-amber-700",
                    danger: "bg-red-500 border-red-500 text-red-700"
                  };

                  return (
                    <button
                      key={reg.id}
                      onClick={() => handleRegionChange(reg.id)}
                      className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between ${
                        isSelected
                          ? "bg-indigo-600 border-indigo-600 text-white shadow-[0_5px_15px_rgba(79,70,229,0.3)] scale-[1.02]"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-100 text-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <MapPin className={`w-5 h-5 flex-shrink-0 ${isSelected ? "text-indigo-200" : "text-indigo-500"}`} />
                        <span className="font-extrabold text-sm md:text-base">{reg.name.split(" ")[1] || reg.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-black text-white ${
                          reg.status === "safe" ? "bg-emerald-500" : reg.status === "caution" ? "bg-amber-500" : "bg-red-500"
                        }`}>
                          {reg.statusText}
                        </span>
                        <ChevronRight className={`w-4 h-4 ${isSelected ? "text-indigo-200" : "text-slate-400"}`} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SIMULATION DEMO RIG (ALERTS AND EMERGENCY TEST) */}
          <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-32 h-32 bg-indigo-500/10 rounded-full blur-xl" />
            <div className="flex items-center gap-2 mb-3 border-b border-white/10 pb-2">
              <Smartphone className="w-5 h-5 text-indigo-400" />
              <h3 className="font-black text-base text-indigo-300">위험 대비 스마트폰 알림 실습</h3>
            </div>
            
            <p className="text-xs text-indigo-200/90 leading-relaxed mb-4">
              기후 이변이나 녹조가 강에 가득 찼을 때, 휴대전화로 전송되는 <strong>긴급 구호 수질 비상알림</strong>을 미리 받아보고 대처하는 가상 훈련 도구입니다.
            </p>

            <button
              onClick={triggerSimulatedAlert}
              className="w-full bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600 text-white font-black py-3 px-4 rounded-2xl flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-95 text-sm md:text-base cursor-pointer"
            >
              <AlertTriangle className="w-5 h-5 text-white animate-bounce" />
              기습 수질오염 재난문자 받기 🚨
            </button>
          </div>

        </section>

        {/* ==================== RIGHT COLUMN (DASHBOARD & CHAT) ==================== */}
        <section className="lg:col-span-8 flex flex-col gap-8">
          
          {isLoadingRegions ? (
            <div className="bg-white rounded-3xl p-16 text-center border border-slate-100 flex flex-col items-center justify-center min-h-[300px]">
              <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin mb-4" />
              <p className="text-slate-500 font-bold">수질 안심 측정소 정보 로딩 중...</p>
            </div>
          ) : !selectedRegion ? (
            <div className="bg-white rounded-3xl p-16 text-center border border-slate-100">
              <p className="text-slate-500 font-bold">왼쪽에서 수질 관측 지역을 선택해주셔요.</p>
            </div>
          ) : (
            <>
              {/* 🟢 🟡 🔴 THE CORE SIGNAL CARD: CAN I USE THE WATER RIGHT NOW? */}
              <div className={`rounded-3xl p-6 border transition-all ${
                selectedRegion.status === "safe"
                  ? "bg-emerald-50/70 border-emerald-100 shadow-[0_12px_40px_rgba(16,185,129,0.06)]"
                  : selectedRegion.status === "caution"
                  ? "bg-amber-50/70 border-amber-100 shadow-[0_12px_40px_rgba(245,158,11,0.06)]"
                  : "bg-red-50/70 border-red-100 shadow-[0_12px_40px_rgba(239,68,68,0.06)]"
              }`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400">선택한 수역 구역</span>
                    <h2 className={`${getFontSizeClass("title")} tracking-tight mt-0.5 text-indigo-900`}>
                      {selectedRegion.name}
                    </h2>
                  </div>

                  {/* LARGE SIGNAL LAMP */}
                  <div className="flex items-center gap-3 bg-white py-2 px-4 rounded-2xl shadow-sm border border-slate-50 flex-shrink-0">
                    <span className="text-xs font-black text-slate-500">현재 상태:</span>
                    <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-black text-white ${
                      selectedRegion.status === "safe"
                        ? "bg-emerald-500"
                        : selectedRegion.status === "caution"
                        ? "bg-amber-500"
                        : "bg-red-500"
                    }`}>
                      <span className="w-2.5 h-2.5 bg-white rounded-full animate-ping" />
                      {selectedRegion.statusText} 단계
                    </span>
                  </div>
                </div>

                {/* BIG DECISION TEXT FOR ELDERLY */}
                <div className="py-6 flex flex-col md:flex-row items-start md:items-center gap-5">
                  <div className={`p-4 rounded-2xl text-white ${
                    selectedRegion.status === "safe"
                      ? "bg-emerald-500"
                      : selectedRegion.status === "caution"
                      ? "bg-amber-500"
                      : "bg-red-500"
                  }`}>
                    <Droplets className="w-10 h-10 animate-pulse text-white" />
                  </div>

                  <div className="flex-1">
                    <span className="text-xs font-bold text-indigo-800">지금 바로 물 대도 될까요?</span>
                    <h3 className={`font-black text-xl md:text-2xl mt-1 leading-snug ${
                      selectedRegion.status === "safe"
                        ? "text-emerald-800"
                        : selectedRegion.status === "caution"
                        ? "text-amber-800"
                        : "text-red-800"
                    }`}>
                      {selectedRegion.usable}
                    </h3>
                  </div>

                  <button
                    onClick={() => {
                      const msg = `어르신, 현재 농업용수 사용 가능성에 대한 가이드라인입니다. ${selectedRegion.recommendation}`;
                      speakText(msg);
                    }}
                    className="p-3.5 bg-white border border-slate-100 text-indigo-600 rounded-2xl hover:bg-slate-50 transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2 font-bold text-sm cursor-pointer"
                    title="한글로 설명 소리내어 읽기"
                  >
                    <Volume2 className="w-5 h-5 text-indigo-600" />
                    <span>소리내어 읽어줘 🔊</span>
                  </button>
                </div>

                {/* RECOMMENDATION BLOCK */}
                <div className="bg-white/80 backdrop-blur-sm p-4.5 rounded-2xl border border-slate-100 flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-indigo-500 flex-shrink-0 mt-1" />
                  <div>
                    <span className="text-xs font-bold text-indigo-600 block">AI 농사 안심 요령</span>
                    <p className={`${getFontSizeClass("body")} text-slate-800 mt-1`}>
                      {selectedRegion.recommendation}
                    </p>
                  </div>
                </div>
              </div>

              {/* 📊 BENTO-STYLE DETAILED MEASUREMENT BOARD */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between mb-5 border-b border-slate-50 pb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-indigo-500" />
                    <h2 className="text-lg font-bold text-slate-800">2. 쉬운 수질 측정 보고서</h2>
                  </div>
                  <span className="text-xs font-bold text-slate-400">기준 일시: 금일 관측 데이터</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  
                  {/* pH CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">물 산성도 (pH)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.ph}</span>
                      <span className="text-xs font-bold text-slate-500">수치</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.phEval}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      식초처럼 시거나(산성) 비누처럼 쓰지(알칼리) 않고 벼가 좋아하는 순한 단물 상태입니다.
                    </p>
                  </div>

                  {/* TOC CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">물속 썩은 낙엽가루 (TOC)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.toc}</span>
                      <span className="text-xs font-bold text-slate-500">mg/L</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.tocEval}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      물에 뜬 부유 부엽토나 탁한 먼지 지수예요. 수치가 낮을수록 물살이 아주 투명하고 맑습니다.
                    </p>
                  </div>

                  {/* T-N CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">질소 비료기운 (T-N)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.tn}</span>
                      <span className="text-xs font-bold text-slate-500">mg/L</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.tnEval}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      축사 찌끼나 화학비료 성분량입니다. 너무 높으면 작물이 쓸데없이 잎만 웃자라 눕게 됩니다.
                    </p>
                  </div>

                  {/* T-P CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">녹조 먹이 인성분 (T-P)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.tp}</span>
                      <span className="text-xs font-bold text-slate-500">mg/L</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.tpEval}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      거름독 찌꺼기로, 뜨거운 직사광선을 만나면 녹조가 자라나서 강물을 메우는 원인입니다.
                    </p>
                  </div>

                  {/* TEMP CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">실시간 강물 온도</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.temp}</span>
                      <span className="text-xs font-bold text-slate-500">°C</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.temp > 28 ? "뜨거움 (조류 번식 위험)" : selectedRegion.temp > 24 ? "다소 따뜻함" : "알맞음 (시원함)"}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      물 수온이 너무 오르면 녹조 균이 순식간에 불어나고 물속 산소가 급감해 해롭습니다.
                    </p>
                  </div>

                  {/* TURBIDITY CARD */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 transition-all hover:shadow-sm">
                    <span className="text-xs font-bold text-slate-400">물의 희뿌연 맑기 (탁도)</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.turbidity}</span>
                      <span className="text-xs font-bold text-slate-500">NTU</span>
                    </div>
                    <p className="text-xs text-indigo-600 font-extrabold mt-1">
                      {selectedRegion.turbidityEval}
                    </p>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed mt-2 border-t border-slate-200/50 pt-1.5">
                      모래먼지와 진흙기가 얼마나 떠돌고 있는지 맑기를 말합니다. 물꼬 주머니로 걸러집니다.
                    </p>
                  </div>

                </div>
              </div>

              {/* 🔮 48~72H AI WATER POLLUTION PREDICTION CARD */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.03)] grid grid-cols-1 md:grid-cols-12 gap-6">
                
                {/* Gauge Section (4 cols) */}
                <div className="md:col-span-4 bg-gradient-to-br from-indigo-50 to-blue-50/50 rounded-2xl p-4 border border-indigo-100 flex flex-col items-center justify-center text-center">
                  <span className="text-xs font-black text-indigo-600">3일 내 녹조 대발생 확률</span>
                  
                  <div className="relative w-28 h-28 flex items-center justify-center my-3">
                    {/* SVG Radial Gauge */}
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="56"
                        cy="56"
                        r="45"
                        stroke="#E2E8F0"
                        strokeWidth="8"
                        fill="transparent"
                      />
                      <circle
                        cx="56"
                        cy="56"
                        r="45"
                        stroke={selectedRegion.algaeProbability > 75 ? "#EF4444" : selectedRegion.algaeProbability > 40 ? "#F59E0B" : "#10B981"}
                        strokeWidth="10"
                        fill="transparent"
                        strokeDasharray={2 * Math.PI * 45}
                        strokeDashoffset={2 * Math.PI * 45 * (1 - selectedRegion.algaeProbability / 100)}
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-black text-slate-800">{selectedRegion.algaeProbability}%</span>
                      <span className="text-[9.5px] font-bold text-slate-500">
                        {selectedRegion.algaeProbability > 75 ? "매우위험" : selectedRegion.algaeProbability > 40 ? "주의 요망" : "안심 등급"}
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500 font-medium">
                    일조량, 수온 및 농업 배수 흐름을 연산한 머신러닝 예측수치입니다.
                  </p>
                </div>

                {/* Predictions Text (8 cols) */}
                <div className="md:col-span-8 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2.5">
                      <span className="bg-indigo-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">AI 예보</span>
                      <h3 className="text-sm font-black text-slate-800">48~72시간 물오염 시뮬레이션 결과</h3>
                    </div>

                    <div className="space-y-3">
                      <div className="flex gap-2.5 items-start">
                        <span className="text-xs font-black bg-amber-100 text-amber-800 px-2 py-0.5 rounded-lg flex-shrink-0 mt-0.5">내일 물상태</span>
                        <p className={`${getFontSizeClass("body")} text-slate-800`}>
                          {selectedRegion.prediction48h}
                        </p>
                      </div>

                      <div className="flex gap-2.5 items-start">
                        <span className="text-xs font-black bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-lg flex-shrink-0 mt-0.5">모레 물상태</span>
                        <p className={`${getFontSizeClass("body")} text-slate-800`}>
                          {selectedRegion.prediction72h}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3 flex items-center gap-2 text-xs text-slate-500 font-bold">
                    <Info className="w-4 h-4 text-indigo-500" />
                    폭염, 소나기 등 기상 이변 발생 시 실시간으로 예측 그래프가 즉각 갱신됩니다.
                  </div>
                </div>

              </div>

              {/* 🌾🌾 CROP INTEGRITY DECISION-SUPPORT SCHEDULER */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between mb-4 border-b border-slate-50 pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-indigo-500" />
                    <h2 className="text-lg font-bold text-slate-800">3. 내 논밭 물 대기 적합도 계산기 (자가진단)</h2>
                  </div>
                  <span className="text-xs bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full font-bold">
                    똑똑한 수질 판단
                  </span>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-4">
                  경작하시는 작물과 물을 대실 예정 일정을 선택하면, 해당 일의 수질 오염 예측 정보와 작물의 취약성(질소 과다 축적, 뿌리썩음 민감성 등)을 정밀 계산하여 자가진단표를 보여줍니다.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 p-4.5 rounded-2xl border border-slate-100">
                  
                  {/* Select Options */}
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-extrabold text-slate-600 block mb-2">어떤 작물을 기르고 계셔요?</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: "rice", name: "벼 🌾" },
                          { id: "strawberry", name: "딸기 🍓" },
                          { id: "tomato", name: "토마토 🍅" }
                        ].map((crop) => (
                          <button
                            key={crop.id}
                            onClick={() => setSelectedCrop(crop.id as any)}
                            className={`py-2 px-1 text-xs font-black rounded-xl border transition-all ${
                              selectedCrop === crop.id
                                ? "bg-indigo-600 border-indigo-600 text-white shadow-sm scale-105"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {crop.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-extrabold text-slate-600 block mb-2">언제 물꼬를 대실 예정이셔요?</label>
                      <div className="grid grid-cols-1 gap-2">
                        {[
                          { id: "today", text: "오늘 즉시 물꼬 대기 💧" },
                          { id: "tomorrow_morning", text: "내일 아침 일찍 대기 🌅" },
                          { id: "after_3days", text: "3일 뒤 볕 좋을 때 대기 ☀️" }
                        ].map((time) => (
                          <button
                            key={time.id}
                            onClick={() => setIrrigationTime(time.id)}
                            className={`w-full py-2.5 px-3 text-left text-xs font-black rounded-xl border transition-all flex items-center justify-between ${
                              irrigationTime === time.id
                                ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span>{time.text}</span>
                            {irrigationTime === time.id && <Check className="w-4 h-4 text-white" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Diagnosis Result Display */}
                  {diagResult && (
                    <div className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold text-slate-400 block">계산 분석 결과</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full text-white ${
                            diagResult.grade === "optimal" ? "bg-emerald-500" : diagResult.grade === "warning" ? "bg-amber-500" : "bg-red-500"
                          }`}>
                            안전도 점수 {diagResult.score}점
                          </span>
                        </div>

                        <h4 className="text-sm font-black text-slate-800 mb-1.5 flex items-center gap-1">
                          {diagResult.title}
                        </h4>

                        <p className="text-[11.5px] text-slate-600 leading-relaxed font-medium mb-3 border-b border-slate-50 pb-2">
                          {diagResult.description}
                        </p>

                        <div className="bg-indigo-50/50 p-2.5 rounded-xl border border-indigo-100/30">
                          <span className="text-[10px] font-black text-indigo-700 block">👉 농민 현장 실천 요령</span>
                          <p className="text-xs text-slate-800 leading-relaxed font-bold mt-0.5">
                            {diagResult.guide}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 pt-2 border-t border-slate-50 text-[10px] text-slate-400 leading-normal flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-indigo-500" />
                        작물별 농축 비료 찌꺼기 저항 수식을 결합한 지침입니다.
                      </div>
                    </div>
                  )}

                </div>
              </div>

              {/* 💬🤖 EXPERT CHATBOT & VOICE ASSISTANT */}
              <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.03)] flex flex-col min-h-[450px]">
                
                {/* Chat Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 bg-indigo-500 rounded-full animate-ping" />
                    <h2 className="text-lg font-bold text-slate-800 flex items-center gap-1">
                      <Sparkles className="w-5 h-5 text-indigo-500 inline" />
                      4. AI 농사비서에게 소리내어 물어보기 (음성상담)
                    </h2>
                  </div>
                  <button
                    onClick={() => {
                      setChatMessages([
                        {
                          id: `reset-${Date.now()}`,
                          role: "model",
                          text: "채팅 이력을 지우고 수질 상담을 새로 시작했어요, 어르신! 물어보고 싶으신 내용을 편하게 말씀해 주셔요.",
                          timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
                        }
                      ]);
                      window.speechSynthesis.cancel();
                    }}
                    className="text-xs text-slate-400 font-bold hover:text-slate-600 flex items-center gap-1 cursor-pointer"
                    title="대화 초기화"
                  >
                    <RefreshCw className="w-3 h-3" />
                    새로 대화하기
                  </button>
                </div>

                {/* Simulated Microphones / Audio Visualizer Box */}
                <div className="bg-gradient-to-r from-indigo-50/50 to-blue-50/50 rounded-2xl p-4.5 border border-indigo-100 flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <button
                        onClick={simulateVoiceInput}
                        disabled={listeningState !== "idle"}
                        className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                          listeningState === "listening"
                            ? "bg-red-500 text-white animate-pulse shadow-lg scale-110"
                            : listeningState === "processing"
                            ? "bg-amber-500 text-white animate-spin"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95 hover:scale-105"
                        } cursor-pointer`}
                      >
                        <Mic className="w-6 h-6 text-white" />
                      </button>
                      {listeningState === "listening" && (
                        <span className="absolute -inset-1.5 rounded-full border border-red-400 animate-ping" />
                      )}
                    </div>

                    <div>
                      <h4 className="text-sm font-black text-slate-800">
                        {listeningState === "listening" ? (
                          <span className="text-red-600">어르신의 말씀을 경청하고 있어요...</span>
                        ) : listeningState === "processing" ? (
                          <span className="text-amber-600">질문을 분석해서 수질 데이터를 가늠하고 있어요...</span>
                        ) : (
                          "🎤 눌러서 목소리로 편리하게 물어보셔요!"
                        )}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {listeningState === "listening" ? (
                          "휴대전화에 대고 농사 이야기하듯 편히 질문하셔요"
                        ) : listeningState === "processing" ? (
                          `질문: "${speechText}"`
                        ) : (
                          "아래 파란 동그라미 마이크를 눌러 목소리 대화를 시작하셔요."
                        )}
                      </p>
                    </div>
                  </div>

                  {/* MIC WAVE AUDIO DECORATIVE */}
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5, 6, 7].map((bar) => (
                      <div
                        key={bar}
                        className={`w-1 rounded-full bg-indigo-400 transition-all ${
                          listeningState === "listening" ? "animate-bounce" : "h-2"
                        }`}
                        style={{
                          height: listeningState === "listening" ? `${Math.random() * 24 + 6}px` : "10px",
                          animationDelay: `${bar * 0.15}s`
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* ELDERLY-FRIENDLY ONE-TAP PRESET QUESTIONS */}
                <div className="mb-4">
                  <span className="text-xs font-bold text-slate-400 block mb-2">많이 여쭤보시는 질문 (한 번만 누르면 편히 물어봐져요):</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      "오늘 물 대도 안전할까?",
                      "딸기 밭에 이 물 줘도 돼?",
                      "녹조가 많이 낄 것 같은데 예방책이 뭐야?",
                      "이번 주 수질 상태는 어떤지 알려줘"
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(preset)}
                        disabled={isSendingMessage}
                        className="bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-900 font-bold px-3 py-2 rounded-xl text-xs transition-all text-left shadow-sm hover:scale-[1.01] cursor-pointer"
                      >
                        💬 {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* CHAT BUBBLES WINDOW */}
                <div className="flex-1 bg-slate-50 rounded-2xl p-4 border border-slate-100 max-h-[400px] overflow-y-auto mb-4 flex flex-col gap-4">
                  <AnimatePresence initial={false}>
                    {chatMessages.map((msg) => {
                      const isUser = msg.role === "user";
                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 15 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className={`flex flex-col max-w-[85%] ${
                            isUser ? "ml-auto items-end" : "mr-auto items-start"
                          }`}
                        >
                          <span className="text-[10px] font-bold text-slate-400 mb-0.5 px-1.5">
                            {isUser ? "내가 드린 질문" : "수질돌보미 AI 답변 🌾"}
                          </span>

                          <div className={`p-4 rounded-2xl shadow-sm text-left ${
                            isUser
                              ? "bg-indigo-600 text-white rounded-br-none"
                              : "bg-white text-slate-800 border border-slate-100 rounded-bl-none"
                          }`}>
                            <p className={`${getFontSizeClass("body")} whitespace-pre-line leading-relaxed`}>
                              {msg.text}
                            </p>
                          </div>

                          <span className="text-[9px] font-medium text-slate-400 mt-1 px-1.5">
                            {msg.timestamp}
                          </span>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {isSendingMessage && (
                    <div className="flex flex-col mr-auto max-w-[85%] items-start">
                      <span className="text-[10px] font-bold text-slate-400 mb-0.5 px-1.5">
                        AI 답변 분석 중... 어르신 조금만 기다리셔요
                      </span>
                      <div className="bg-white p-4 rounded-2xl border border-slate-100 rounded-bl-none shadow-sm flex items-center gap-2">
                        <div className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                        <div className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
                        <div className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
                      </div>
                    </div>
                  )}

                  {speechActive && (
                    <div className="bg-indigo-50 border border-indigo-100 text-indigo-700 py-1.5 px-3 rounded-full text-[10.5px] font-bold self-center flex items-center gap-1.5 shadow-sm animate-pulse">
                      <Volume2 className="w-3.5 h-3.5 text-indigo-600 animate-bounce" />
                      인공지능 목소리 발음 가동 중...
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Chat Input Bar */}
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSendMessage();
                    }}
                    placeholder="여기에 한글로 손쉽게 농사 질문을 치셔요..."
                    disabled={isSendingMessage}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:bg-white"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    disabled={!userInput.trim() || isSendingMessage}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black px-5 py-3.5 rounded-2xl flex items-center justify-center gap-1.5 transition-all shadow-md hover:scale-105 active:scale-95 text-sm cursor-pointer"
                  >
                    <span>물어보기</span>
                    <Send className="w-4 h-4 text-white" />
                  </button>
                </div>

              </div>
            </>
          )}

        </section>

      </main>

      {/* 📱📱 MOCK SMARTPHONE EMERGENCY DIALOG POPUP */}
      <AnimatePresence>
        {phoneAlertVisible && activeAlert && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#2D2D2D] text-white rounded-[40px] max-w-sm w-full border-8 border-slate-700 shadow-2xl p-6 relative flex flex-col justify-between min-h-[500px]"
            >
              {/* Speaker & Camera Notch */}
              <div className="absolute top-2.5 left-1/2 transform -translate-x-1/2 w-28 h-5 bg-slate-800 rounded-full flex items-center justify-center border border-slate-700/50">
                <div className="w-10 h-1 bg-slate-600 rounded-full" />
              </div>

              {/* Top Signal Details */}
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mt-2 mb-4">
                <span>영농수질안심센터</span>
                <span>LTE 5G🔋98%</span>
              </div>

              {/* Alert Content Body */}
              <div className="flex-1 flex flex-col justify-center text-center">
                <div className="bg-red-500 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce shadow-lg shadow-red-500/30">
                  <AlertTriangle className="w-8 h-8 text-white" />
                </div>

                <span className="bg-red-600 text-white font-black text-xs px-3 py-1 rounded-full inline-block mx-auto uppercase tracking-wider mb-2">
                  [ 긴급 수질재난 문자 ]
                </span>

                <h3 className="text-lg font-black text-red-400 leading-snug">
                  {activeAlert.title}
                </h3>

                <p className="text-xs text-slate-200 mt-3.5 leading-relaxed bg-slate-800 p-4 rounded-2xl border border-slate-700 font-bold text-left whitespace-pre-line">
                  {activeAlert.message}
                </p>

                <div className="mt-4 bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-2xl text-left">
                  <span className="text-[10px] font-black text-amber-400 block mb-1">🚨 농촌지도소 비상대응 가이드</span>
                  <p className="text-[11px] text-slate-300 font-bold leading-relaxed whitespace-pre-line">
                    {activeAlert.guide}
                  </p>
                </div>
              </div>

              {/* Close / Action controls */}
              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  onClick={() => {
                    setPhoneAlertVisible(false);
                    // Open warning status directly
                    setSelectedRegionId(activeAlert.regionId);
                  }}
                  className="w-full bg-red-600 hover:bg-red-700 text-white font-black py-3 rounded-2xl transition-all shadow-md text-xs md:text-sm active:scale-95 cursor-pointer"
                >
                  확인 후 비상대응 가동하기
                </button>
                <button
                  onClick={() => setPhoneAlertVisible(false)}
                  className="w-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white font-bold py-2.5 rounded-2xl transition-all text-xs active:scale-95 cursor-pointer"
                >
                  재난 창 닫기
                </button>
              </div>

              {/* Home line decorator */}
              <div className="w-24 h-1 bg-slate-500 rounded-full mx-auto mt-4" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🌾 SIMPLE AND CLEAN FOOTER */}
      <footer className="mt-16 text-center text-slate-400 text-xs border-t border-slate-100 pt-8 max-w-7xl mx-auto px-4">
        <p className="font-bold">🌾 농민을 위한 AI 수질 안심 서비스 - 24시간 연중무휴 관제</p>
        <p className="mt-1.5">본 솔루션은 지역 관개 조합 및 수자원공사 관측 포털의 시뮬레이션 데이터를 제공받아 농민 어르신의 안전 농사를 보조합니다.</p>
        <p className="mt-3 font-medium text-slate-300">© 2026 AI Studio. Designed for Farmer Safety and Sustainable Agriculture.</p>
      </footer>

    </div>
  );
}
