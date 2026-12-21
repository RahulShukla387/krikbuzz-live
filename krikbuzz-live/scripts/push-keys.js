import { generateVAPIDKeys } from 'web-push';
const { publicKey, privateKey } = generateVAPIDKeys();
console.log('Keep these out of Git. Save both in the hosting secret manager.');
console.log('VAPID_PUBLIC_KEY=' + publicKey + '\nVAPID_PRIVATE_KEY=' + privateKey);
