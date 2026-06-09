export const options = {
    stages: [
        { duration: '30s', target: 5  },
        { duration: '1m',  target: 20 },
        { duration: '1m',  target: 50 },
        { duration: '30s', target: 0  },
    ],
    thresholds: {
        http_req_failed:      ['rate<0.05'],
        http_req_duration:    ['p(95)<3000'],
        exam_submit_duration: ['p(95)<5000'],
    },
};