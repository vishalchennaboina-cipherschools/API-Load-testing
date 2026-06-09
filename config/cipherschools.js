export const options = {
    stages: [
        { duration: '30s', target: 40  },
        { duration: '1m',  target: 80  },
        { duration: '1m',  target: 200 },
        { duration: '1m',  target: 400 },
        { duration: '30s', target: 0   },
    ],
    thresholds: {
        http_req_failed:   ['rate<0.10'],
        http_req_duration: ['p(95)<3000'],
    },
};