export const options = {
    stages: [
  { duration: '3m', target: 200 },
  { duration: '3m', target: 500 },
  { duration: '3m', target: 1000 },
  { duration: '15m', target: 1000 },
  { duration: '6m', target: 0 },
],
    thresholds: {
        http_req_failed:   ['rate<0.01'],    // <1% error rate (SLA)
        http_req_duration: ['p(95)<3000', 'p(99)<5000'],
    },
};
