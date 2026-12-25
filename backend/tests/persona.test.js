const test = require('node:test');
const assert = require('node:assert/strict');
const { Session } = require('../db/init');

test('AXON sessions support four isolated personas', () => {
  const persona = Session.schema.path('persona');
  assert.ok(persona, 'persona field is present on session schema');
  assert.equal(persona.options.default, 'assistant');
  assert.deepEqual(persona.options.enum, ['assistant', 'financial', 'coder', 'concise']);
});

test('legacy sessions default to AXON Core', () => {
  const session = new Session({ id: 'legacy-test', user_id: 'test-user', title: 'Legacy chat' });
  assert.equal(session.persona, 'assistant');
});
