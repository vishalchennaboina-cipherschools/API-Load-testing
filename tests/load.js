export const options = {
    stages: [
  { duration: '1m', target: 10 },
  { duration: '2m', target: 15 },
  { duration: '2m', target: 25 },
  { duration: '5m', target: 25 },
  { duration: '3m', target: 0 },
],
    thresholds: {
        http_req_failed:   ['rate<0.01'],    // <1% error rate (SLA)
        http_req_duration: ['p(95)<3000', 'p(99)<5000'],
    },
};
