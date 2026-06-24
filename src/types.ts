export interface CropUsability {
  rice: "optimal" | "warning" | "danger";
  strawberry: "optimal" | "warning" | "danger";
  tomato: "optimal" | "warning" | "danger";
  riceDesc: string;
  strawberryDesc: string;
  tomatoDesc: string;
}

export interface WaterQualityData {
  id: string;
  name: string;
  riverSystem: string;
  status: "safe" | "caution" | "danger";
  statusText: string;
  usable: string;
  ph: number;
  phEval: string;
  toc: number;
  tocEval: string;
  tn: number;
  tnEval: string;
  tp: number;
  tpEval: string;
  temp: number;
  turbidity: number;
  turbidityEval: string;
  cropUsability: CropUsability;
  prediction48h: string;
  prediction72h: string;
  algaeProbability: number;
  recommendation: string;
  alertTriggered: boolean;
  alertMessage?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
}

export interface SimulatedAlert {
  regionId: string;
  regionName: string;
  timestamp: string;
  level: "danger" | "warning";
  title: string;
  message: string;
  guide: string;
}
