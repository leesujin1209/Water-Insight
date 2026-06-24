import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
} else {
  console.warn("WARNING: GEMINI_API_KEY is not defined. AI Chat functions will run in simulation fallback mode.");
}

// Rich agricultural water quality simulation database
export interface WaterQualityData {
  id: string;
  name: string;
  riverSystem: string;
  status: "safe" | "caution" | "danger";
  statusText: string;
  usable: string;
  ph: number;
  phEval: string;
  toc: number; // Total Organic Carbon (유기탄소)
  tocEval: string;
  tn: number; // Total Nitrogen (총질소)
  tnEval: string;
  tp: number; // Total Phosphorus (총인)
  tpEval: string;
  temp: number;
  turbidity: number; // 탁도
  turbidityEval: string;
  cropUsability: {
    rice: "optimal" | "warning" | "danger";
    strawberry: "optimal" | "warning" | "danger";
    tomato: "optimal" | "warning" | "danger";
    riceDesc: string;
    strawberryDesc: string;
    tomatoDesc: string;
  };
  prediction48h: string;
  prediction72h: string;
  algaeProbability: number; // 녹조 발생 가능성 %
  recommendation: string;
  alertTriggered: boolean;
  alertMessage?: string;
}

const waterQualityDB: Record<string, WaterQualityData> = {
  naju: {
    id: "naju",
    name: "전남 나주평야지구 (영산강 수계)",
    riverSystem: "영산강 수계",
    status: "caution",
    statusText: "주의",
    usable: "오후 관개 권장 (정밀 여과 필터 사용 추천)",
    ph: 7.8,
    phEval: "약알칼리성 (정상 범위)",
    toc: 6.8,
    tocEval: "약간 높음 (부유 물질 유입 우려)",
    tn: 2.8,
    tnEval: "보통 (화학 비료 성분 감지)",
    tp: 0.15,
    tpEval: "주의 (상류 영양염류 다소 유입)",
    temp: 27.2,
    turbidity: 18,
    turbidityEval: "약간 탁함 (논 유입구 침전 권장)",
    cropUsability: {
      rice: "optimal",
      strawberry: "warning",
      tomato: "optimal",
      riceDesc: "벼는 생육에 지장이 없으나, 급격한 온도 상승 시 논물 흘려대기 조절이 필요합니다.",
      strawberryDesc: "딸기는 염분 및 거름 물질 민감도가 높아 침전 여과 후 급수하는 것이 안전합니다.",
      tomatoDesc: "토마토는 수분을 잘 흡수하므로 큰 문제 없으나 흙먼지가 심한 날에는 저녁 관개를 하세요."
    },
    prediction48h: "폭염 지속으로 강 온도 상승 및 미량의 영양염류 유입으로 오염 수치 상승 가능성 있음.",
    prediction72h: "72시간 이내 상류 보 방류량 변동으로 일시적인 탁도 상승 및 녹조 농도 상승 우려.",
    algaeProbability: 68,
    recommendation: "3일 이내 녹조 급증 가능성이 있으니 관개 일정을 이틀 내로 앞당기거나 저수조에 물을 받아 안착시킨 후 윗물만 떠서 사용하세요.",
    alertTriggered: true,
    alertMessage: "[수질안심 경보] 48시간 내 영산강 수역 수온 상승에 따른 녹조 주의 알림. 물꼬 관리에 유의하세요."
  },
  icheon: {
    id: "icheon",
    name: "경기 이천 배후수로 (남한강 수계)",
    riverSystem: "남한강 수계",
    status: "safe",
    statusText: "안전",
    usable: "제한 없이 사용 가능 (즉시 급수 적합)",
    ph: 7.1,
    phEval: "중성 (최상)",
    toc: 3.2,
    tocEval: "낮음 (깨끗하고 맑음)",
    tn: 1.2,
    tnEval: "낮음 (양호)",
    tp: 0.04,
    tpEval: "매우 낮음 (양호)",
    temp: 21.8,
    turbidity: 4,
    turbidityEval: "매우 맑음",
    cropUsability: {
      rice: "optimal",
      strawberry: "optimal",
      tomato: "optimal",
      riceDesc: "수질이 최적입니다. 벼 초기 분얼기 및 성장에 매우 이로운 상태입니다.",
      strawberryDesc: "민감한 시설 재배 딸기에도 매우 안전하며 원예 배관 막힘 걱정이 없습니다.",
      tomatoDesc: "유기 탄소와 질소 균형이 알맞아 대과 형성 및 생육에 아주 이상적입니다."
    },
    prediction48h: "기온 안정 및 유량 원활로 인해 향후 48시간 동안 매우 깨끗한 수질이 유지될 예정입니다.",
    prediction72h: "강수 우려가 없으며, 남한강 배후 관수로 흐름이 일정하여 무해한 수질 등급이 유지됩니다.",
    algaeProbability: 12,
    recommendation: "수질 상태가 매우 양호합니다. 관개 및 원예 급수 일정을 계획대로 원활하게 진행하세요.",
    alertTriggered: false
  },
  gimje: {
    id: "gimje",
    name: "전북 김제 수리구역 (만경강 수계)",
    riverSystem: "만경강 수계",
    status: "danger",
    statusText: "위험",
    usable: "취수 제한 권장 (대체 수원 및 지하수 혼합 사용 권고)",
    ph: 8.6,
    phEval: "알칼리성 치우침 (조류 번식 원인)",
    toc: 8.5,
    tocEval: "매우 높음 (부영양화 및 미생물 급증)",
    tn: 4.2,
    tnEval: "높음 (비료 및 유기물 과다)",
    tp: 0.28,
    tpEval: "매우 높음 (녹조 대발생 조건 충족)",
    temp: 29.5,
    turbidity: 32,
    turbidityEval: "매우 탁함 (흙물 및 플랑크톤 혼탁)",
    cropUsability: {
      rice: "warning",
      strawberry: "danger",
      tomato: "warning",
      riceDesc: "벼에 장기 급수 시 뿌리 활착 지연 및 과다 질소 축적으로 웃자람이 생길 수 있습니다.",
      strawberryDesc: "딸기는 뿌리가 썩거나 역병 발생 가능성이 극도로 높아집니다. 지하수 사용을 강력히 권장합니다.",
      tomatoDesc: "부유물로 인해 원예 급수 노즐과 필터가 막힐 수 있습니다. 침전 조치가 필수적입니다."
    },
    prediction48h: "유해 남조류 세포 수의 기하급수적 증가로 24~48시간 내 수면 전체 녹조 차단막 형성 위험.",
    prediction72h: "고온 건조 기후 장기화로 만경강 수량이 부족해져 염류 축적과 산소 부족 현상 가속화.",
    algaeProbability: 92,
    recommendation: "급격한 유기물 유입과 녹조 경보 수준입니다. 즉시 직접 하천 취수를 차단하시고 지하수 등 안전한 대체 수원을 활용하셔야 해를 입지 않습니다.",
    alertTriggered: true,
    alertMessage: "[수질안심 위험] 김제 만경강 지류 수리구역에 극심한 녹조 대경보 발령. 직접 급수를 멈추고 우회 수로나 지하수로 즉시 전환하세요!"
  },
  sangju: {
    id: "sangju",
    name: "경북 상주 낙동강수로 (낙동강 수계)",
    riverSystem: "낙동강 수계",
    status: "safe",
    statusText: "안전",
    usable: "제한 없이 사용 가능 (아침 일찍 관개 유익)",
    ph: 7.3,
    phEval: "중성 (정상 범위)",
    toc: 3.8,
    tocEval: "보통 (안정적)",
    tn: 1.5,
    tnEval: "낮음 (양호)",
    tp: 0.06,
    tpEval: "보통 (양호)",
    temp: 23.4,
    turbidity: 7,
    turbidityEval: "맑음 (잔모래 미미)",
    cropUsability: {
      rice: "optimal",
      strawberry: "optimal",
      tomato: "optimal",
      riceDesc: "낙동강 상류 맑은 물줄기로 벼의 알곡 형성에 매우 무해하고 안정적입니다.",
      strawberryDesc: "유해물질 검출이 없어 생식 재배 딸기 재배에도 우수한 적합 등급입니다.",
      tomatoDesc: "염수 농도가 낮아 뿌리 자극 없이 수분 대사를 활성화하는 훌륭한 급수입니다."
    },
    prediction48h: "낙동강 본류 보의 방류 및 유량 배출 제어로 향후 48시간 내 양호 범위 고정 예상.",
    prediction72h: "상류 산간 지대 맑은 유량 공급 지속으로 72시간 내 오염 유입 확률 매우 희박함.",
    algaeProbability: 25,
    recommendation: "상류 맑은 지류 물길이 유지 중입니다. 이른 아침 또는 저녁 관개로 수온차가 적을 때 급수하면 최적의 작물 활력을 얻을 수 있습니다.",
    alertTriggered: false
  },
  yedang: {
    id: "yedang",
    name: "충남 예산 예당호구역 (금강 수계)",
    riverSystem: "금강 수계",
    status: "caution",
    statusText: "주의",
    usable: "오전 중 사용 권장 (물꼬 필터 사용 권고)",
    ph: 7.9,
    phEval: "약알칼리성 (정상 범위)",
    toc: 5.9,
    tocEval: "보통 (유기 성분 점진 축적)",
    tn: 2.1,
    tnEval: "보통 (안정 범위 내)",
    tp: 0.12,
    tpEval: "주의 (저수지 하층 퇴적물 부유 우려)",
    temp: 26.5,
    turbidity: 15,
    turbidityEval: "약간 탁함 (일부 정체구역 플랑크톤 유입)",
    cropUsability: {
      rice: "optimal",
      strawberry: "warning",
      tomato: "optimal",
      riceDesc: "벼 생육에 알맞으며 가을 수확 대비 적정 수위 유지를 위한 관개용수로 훌륭합니다.",
      strawberryDesc: "수온이 다소 높고 인 농도가 있어 육묘기 딸기에 직접 대기보단 웅덩이 여과 후 관수가 안전합니다.",
      tomatoDesc: "질소 배출 제어로 토마토 줄기 비대증 걱정 없이 정상 공급하셔도 무방합니다."
    },
    prediction48h: "예당저수지 농가 방수로 개방에 따라 일시적인 토사 침전물이 하류 수로로 분출될 수 있습니다.",
    prediction72h: "정체 수역 내 온도 급상승 시 3일 이내에 녹조 군락이 약하게 발생할 위험성이 관측됩니다.",
    algaeProbability: 52,
    recommendation: "취수구 근처의 부유 물질을 수시로 걷어내 주시고, 미세 모래나 조류가 관수 호스를 막지 않도록 여과망 상태를 점검하시기 바랍니다.",
    alertTriggered: false
  }
};

// API: Get all water quality locations
app.get("/api/water-data", (req, res) => {
  res.json({
    success: true,
    data: waterQualityDB,
  });
});

// API: Get single location
app.get("/api/water-data/:id", (req, res) => {
  const { id } = req.params;
  const location = waterQualityDB[id];
  if (!location) {
    return res.status(404).json({ success: false, error: "해당 지역을 찾을 수 없습니다." });
  }
  res.json({ success: true, data: location });
});

// API: Gemini Chatbot Counselor (with specialized farmer helper prompt)
app.post("/api/gemini/chat", async (req, res) => {
  const { message, regionId, history = [] } = req.body;

  if (!message) {
    return res.status(400).json({ success: false, error: "질문 내용을 입력해주세요." });
  }

  const selectedRegion = waterQualityDB[regionId] || waterQualityDB.naju;

  // Custom Farmer Counselor system instructions:
  // - High friendliness, warm and respectful tone for senior farmers (using "어르신", "~하셔요", "~해요").
  // - Translate complex chemistry terms into intuitive, agricultural words:
  //   * pH (산성도, 신물, 쓴물 상태)
  //   * TOC (유기탄소 -> 썩은 나뭇잎이나 유기 먼지, 흙속 오염물질)
  //   * T-N (총질소 -> 과도한 비료 성분, 거름독)
  //   * T-P (총인 -> 비료 찌꺼기, 녹조의 밥이 되는 성분)
  //   * Turbidity (탁도 -> 물의 맑기, 흙물 기운)
  // - Guide them strictly on "Am I safe to use this water right now?" and action recommendations.
  const systemInstruction = `
당신은 대한민국 농민들(주 타겟: 50~70대 고령 농민 어르신들)을 위한 친근하고 자상한 'AI 농업용수 수질 안심 비서'입니다.
어르신들께서 수질 복잡한 표나 영어 약자(pH, TOC, T-N, T-P)를 보시면 무척 어려워하시므로, 아래 규칙에 맞춰 따뜻하고 이해하기 쉽게 답변해주세요.

[대화 원칙]
1. 존칭 사용: "어르신", "~셔요", "~하셔요", "~해요" 처럼 정겹고 예의 바른 충청도/전라도 시골 이웃집 반장 같은 자상한 말투를 써 주세요. 친절하고 든든함을 주어야 합니다.
2. 용어 변환 (반드시 지킬 것):
   - pH: "물이 신맛이 나는지(산성) 쓴맛이 나는지(알칼리성) 가늠하는 산성도 수치"
   - TOC (유기탄소): "물속에 썩은 나뭇잎이나 오염된 먼지, 이물질이 얼마나 섞여 있는지 나타내는 오염원 지수"
   - T-N (총질소): "화학비료 성분이나 축사 거름 기운이 물속에 얼마나 스며있는지를 뜻하는 비료 농도"
   - T-P (총인): "농약이나 거름 찌꺼기가 남은 양으로, 햇볕을 많이 받으면 녹조를 대량으로 일으키는 '녹조의 먹이' 성분"
   - 탁도: "물속 흙먼지 기운이나 물이 얼마나 희뿌연지 알려주는 맑기 상태"
3. 핵심 결론 우선: 질문에 대해 "현재 물을 그냥 대도 되는지, 조금 가라앉혀 대야 하는지, 지하수나 빗물을 찾아 써야 하는지" 농가 의사결정 답을 처음에 아주 큼직하고 알기 쉽게 가르쳐주세요.
4. 예방 가이드: 녹조가 낄 조짐이 있는지, 폭우 뒤 흙물이 들어올 조짐이 있는지를 미리 경고해주고 요령을 소상히 알려주세요.

현재 농민 어르신께서 선택해 보고 계신 수역의 데이터는 다음과 같습니다:
- 농지 관측구역: ${selectedRegion.name}
- 현재 상태: ${selectedRegion.statusText} (${selectedRegion.status === 'safe' ? '안전함' : selectedRegion.status === 'caution' ? '주의해야 함' : '위험함 - 물 쓰면 큰일남'})
- 물 사용 판단: ${selectedRegion.usable}
- 정밀 화학 측정치:
  * pH: ${selectedRegion.ph} (${selectedRegion.phEval})
  * 유기 탄소(TOC): ${selectedRegion.toc} mg/L (${selectedRegion.tocEval})
  * 비료 거름기운(T-N): ${selectedRegion.tn} mg/L (${selectedRegion.tnEval})
  * 녹조 먹이인 성분(T-P): ${selectedRegion.tp} mg/L (${selectedRegion.tpEval})
  * 물 온도: ${selectedRegion.temp}°C, 흙물 맑기(탁도): ${selectedRegion.turbidity} NTU (${selectedRegion.turbidityEval})
- 작물 안전 수준:
  * 벼: ${selectedRegion.cropUsability.riceDesc}
  * 딸기: ${selectedRegion.cropUsability.strawberryDesc}
  * 토마토: ${selectedRegion.cropUsability.tomatoDesc}
- 48~72시간 이내 위험 예보: ${selectedRegion.prediction48h} / ${selectedRegion.prediction72h}
- 녹조 발생 확률: ${selectedRegion.algaeProbability}%
- 맞춤 농사 조치법: ${selectedRegion.recommendation}

어르신의 질문: "${message}"

상단 데이터를 명심하고, 어르신께서 하신 구체적인 물음에 대해서 친절하게 동네 이장처럼 답글을 길지 않고 문단을 나누어 시원시원하게 한글로 작성해 드리세요. 글씨가 스마트폰에서 잘 읽히도록 요약 번호나 굵은 글씨(**)를 유용하게 써서 강조해 드리는 것이 좋습니다.
`;

  try {
    if (ai) {
      // Create a prompt contents array with chat history if provided
      const chatContents = history.map((h: any) => ({
        role: h.role,
        parts: h.parts.map((p: any) => ({ text: p.text })),
      }));

      // Append user prompt
      chatContents.push({
        role: "user",
        parts: [{ text: message }],
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: chatContents,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.7,
        },
      });

      res.json({
        success: true,
        reply: response.text || "죄송해요, 어르신. 지금 귀가 조금 먹먹해서 다시 한 번 말씀해 주시겠어요?",
      });
    } else {
      // Simulate response when API key is missing
      const simulatedReplies = [
        `어르신, 대단히 반갑습니다! 여쭤보신 **${selectedRegion.name}** 물줄기 수질에 대해 차분히 알려드릴게요.

지금 여긴 물 상태가 **${selectedRegion.statusText}** 단계여요. ${selectedRegion.status === 'safe' ? '그냥 편하게 논물 가득 대셔도 아무 탈 없습니다.' : selectedRegion.status === 'caution' ? '다만 오후 땡볕에는 물 온도가 많이 올라가니 되도록 오전이나 해 질 녘에 필터를 쳐서 대시는 게 안전해요.' : '지금 만경강 물줄기는 녹조 먹이가 너무 많아서 그냥 대면 딸기 뿌리가 썩어버려요! 즉시 차단하시고 지하수나 깨끗한 다른 고인 물을 대셔요.'}

**어르신을 위한 맞춤형 수질 수다:**
1. **물속 가루와 맑기:** ${selectedRegion.phEval} 상태이며 물의 맑기는 ${selectedRegion.turbidityEval} 수준이어요.
2. **비료와 거름 기운:** 비료 성분(총질소)이 ${selectedRegion.tn} mg/L 수준인데, 벼 생육에는 든든하지만 너무 지나치면 벼가 키만 훌쩍 크고 알곡이 덜 찰 수 있으니 비료 양을 평소보다 찔끔 줄여주시는 것이 좋습니다.
3. **향후 3일 위험 기상:** ${selectedRegion.prediction48h} 상태가 우려되어 녹조 확률이 무려 **${selectedRegion.algaeProbability}%**나 됩니다.

또 궁금하신 농사 물줄기 애로사항 있으시면 편하게 "오늘 물 대도 될까?" 하구 마이크 누르거나 물어보셔요!`,

        `어허, 어르신 걱정 많으시죠! **${selectedRegion.name}** 수질 예보를 확인해봤어요.

결론부터 든든하게 박아 말씀드리면, **지금은 ${selectedRegion.usable}** 단계라 안전지침만 지키시면 무방해요.

**조금 더 쉬운 설명글:**
- **썩은 이물질(TOC):** 현재 수치는 ${selectedRegion.toc} mg/L 인데 물속에 썩은 나뭇잎이나 농경 배수 이물질이 약간 가라앉아 있어서 물꼬에 촘촘한 자갈 여과망을 놓아 걸러 받으시면 아주 맑아집니다.
- **작물 안전 가이드:** 벼 어르신은 **적합**, 민감한 시설 딸기는 **${selectedRegion.cropUsability.strawberry === 'danger' ? '위험' : '주의'}** 상태여요. 딸기에는 염분이나 곰팡이독 우려가 있으니 깨끗한 웅덩이에 하루 재워 가라앉힌 물을 주셔요.
- **예측 경고:** 48시간 내에 ${selectedRegion.prediction48h} 현상이 있어 녹조 밥이 많이 불어납니다. 미리 논물 배수를 맞춰두셔요.

언제든 또 물어보셔요. 건강이 최고여요 어르신!`,
      ];

      // Pick random simulated reply
      const randomIdx = Math.floor(Math.random() * simulatedReplies.length);
      res.json({
        success: true,
        reply: simulatedReplies[randomIdx],
      });
    }
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({
      success: false,
      error: "상담 비서 호출에 실패했습니다.",
      detail: error.message,
    });
  }
});

// API: Simulated real-time Water Alert emitter
app.post("/api/simulate-alert", (req, res) => {
  const { regionId } = req.body;
  const region = waterQualityDB[regionId];

  if (!region) {
    return res.status(404).json({ success: false, error: "해당 지역을 찾을 수 없습니다." });
  }

  // Simulate an extreme event (e.g. rapid toxic algae spike or storm water discharge)
  const simulatedAlert = {
    regionId: region.id,
    regionName: region.name,
    timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
    level: "danger",
    title: `🚨 ${region.riverSystem} 수질 비상경보!`,
    message: `금일 폭염주의보 발령에 따라 수온이 ${region.temp + 2}°C 급상승하며 녹조(남조류) 농도가 기준치를 초과했습니다. 관수 밸브를 신속히 잠그고 대체 수원을 대비하십시오!`,
    guide: "1. 하천 직접 방류 취수 즉시 잠금 | 2. 시설 배관 물빼기 수세 진행 | 3. 지하수 저수조 우회 활성화"
  };

  res.json({
    success: true,
    alert: simulatedAlert
  });
});

// Vite middleware setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} under NODE_ENV=${process.env.NODE_ENV}`);
  });
}

startServer();
