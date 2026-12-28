export const environment = {
  production: false,
  apiUrls: {
    local: 'http://localhost:3000/api/',
    remote: 'http://192.168.68.56:3000/api/'
  },
  defaultModel: 'gpt-4.1',
  defaultTemperature: 0.7,
  /** Dev only: fake the Gmail contract (status, consent redirect, 409) in the browser. */
  gmailContractMock: false
};
