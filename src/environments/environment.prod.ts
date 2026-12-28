export const environment = {
  production: true,
  apiUrls: {
    local: '/api/',
    remote: '/api/'
  },
  defaultModel: 'gpt-4.1',
  defaultTemperature: 0.7,
  /** Dev only: fake the Gmail contract (status, consent redirect, 409) in the browser. */
  gmailContractMock: false
};
