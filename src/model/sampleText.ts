// Shown in the page's text box, and run by scripts/run-pipeline-node.mjs.
// Everything personal in it is made up: the card is a published test number
// that passes the Luhn check, the key is fake, and the .example domain
// cannot exist.
export const SAMPLE_TEXT = [
  'Maria Okafor emailed Daniel Reyes from Acme Corp in Lisbon.',
  'She can be reached at maria.okafor@acme-corp.example or +351 912 345 678.',
  'His laptop at 192.168.10.24 was billed to the test card 4111 1111 1111 1111.',
  'The deploy script holds the key sk-proj-AbCdEfGh1234567890AbCdEfGh12 (a fake one).',
].join('\n')
