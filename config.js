export const WS_CONFIG = {
  BASE_URL: 'ws://localhost',   //ws://172.20.10.4',
  PORTS: {
    SOLDIER_DATA: 8001,
    KILL_FEED: 8002,
    STATS: 8003,
  },
  getSoldierWsUrl: () => `${WS_CONFIG.BASE_URL}:${WS_CONFIG.PORTS.SOLDIER_DATA}/ws`,
  getKillFeedWsUrl: () => `${WS_CONFIG.BASE_URL}:${WS_CONFIG.PORTS.KILL_FEED}/ws`,
  getStatsWsUrl: () => `${WS_CONFIG.BASE_URL}:${WS_CONFIG.PORTS.STATS}/ws`,
};