// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 제미니가 만든 오프닝 v9의 시간표(초). 방송 음성의 길이와 장면이 바뀌는 때이고, 숫자는 원본 그대로다.
export const CNN_DUR = 15.45;
export const CP24_VOICE_DUR = 14.93;
export const CP24_DUR = 16.42;
export const ARD_DUR = 17.23;
export const BBC_DUR = 19.49;

export const T_CNN_START = 5.6;
export const T_THERMAL = T_CNN_START + 6.5;
export const T_CP24_START = T_CNN_START + CNN_DUR + 0.35;
export const T_SIGNAL_LOSS = T_CP24_START + CP24_VOICE_DUR;
export const T_ARD_START = T_CP24_START + CP24_DUR + 0.30;
export const T_ARD_RAMSTEIN = T_ARD_START + 8.6;
export const T_OVERRIDE = T_ARD_START + ARD_DUR + 0.35;
export const T_BBC_START = T_OVERRIDE + 6.2;
export const T_BBC_FLEET = T_BBC_START + 4.4;
export const T_BBC_FIGHTERS = T_BBC_START + 9.2;
export const T_BBC_TANKS = T_BBC_START + 14.1;
export const T_SEOUL_LOCK = T_BBC_START + BBC_DUR + 0.35;
export const T_END_CARD = T_SEOUL_LOCK + 5.8;
export const T_TOTAL = T_END_CARD + 5.2;
