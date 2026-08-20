import { generateKeyPairSync,sign } from 'node:crypto';
import { describe,expect,it } from 'vitest';
import { verifyAdmobSignature } from './routes/rewards.js';

describe('AdMob SSV signature verification',()=>{
  it('accepts only an untampered ECDSA signed query',()=>{
    const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
    const query='ad_network=1&ad_unit=2&reward_amount=1&transaction_id=abc&user_id=123';
    const signature=sign('sha256',Buffer.from(query),privateKey).toString('base64url');
    const pem=publicKey.export({type:'spki',format:'pem'}).toString();
    expect(verifyAdmobSignature(query,signature,pem)).toBe(true);
    expect(verifyAdmobSignature(`${query}4`,signature,pem)).toBe(false);
  });
});
