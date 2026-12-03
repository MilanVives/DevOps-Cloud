// k6-loadtest: k6 run -e URL=https://jouw-domein/api/pets load-test.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 20 },  // in 1 minuut naar 20 gelijktijdige gebruikers
    { duration: '3m', target: 20 },  // 3 minuten volhouden: de HPA schaalt op
    { duration: '1m', target: 0 },   // afbouwen
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],    // minder dan 1% fouten
    http_req_duration: ['p(95)<500'],  // 95% van de requests onder 500 ms
  },
};

export default function () {
  const res = http.get(__ENV.URL);
  check(res, { 'status 200': (r) => r.status === 200 });
}
