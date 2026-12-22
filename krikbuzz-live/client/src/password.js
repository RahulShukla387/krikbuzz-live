const common = new Set([
  '12345678',
  '123456789',
  'password',
  'password123',
  'qwerty123',
  '11111111',
  'letmein',
  'iloveyou',
  'admin',
  'welcome',
  'qwerty',
  'qwertyuiop',
  'abc123',
  'changeme',
  'football',
  'monkey',
  'dragon',
  'baseball',
  'sunshine',
  'passw0rd',
  'cricket',
  'abcd1234',
  'abcdefgh',
  'trustno1',
  'secret',
  'demofan',
  'passwordpassword',
  'qwertyuiopasdfgh',
  'abcdefghijklmnop',
  'iloveyouforever',
]);
export function passwordProblem(value, minimum = 15) {
  if (typeof value !== 'string' || !value.trim()) return 'Enter a password.';
  if (new TextEncoder().encode(value).length > 72) return 'Use at most 72 UTF-8 bytes.';
  const s = value.normalize('NFKC').trim().toLowerCase();
  if (
    [...common].some((word) => s.startsWith(word) && /^[\d!@#$%^&*._-]*$/.test(s.slice(word.length))) ||
    /^(?:1234567890?)+\d*$/.test(s) ||
    /^(.)\1+$/.test(s) ||
    '12345678901234567890'.includes(s)
  )
    return 'Choose a less common password.';
  if ([...value].length < minimum) return 'Use at least ' + minimum + ' characters.';
  return '';
}
