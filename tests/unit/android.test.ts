import{test}from'node:test';import assert from'node:assert/strict';
import{validateAndroidConfig,assetLinks}from'../../scripts/android-config.mjs';
const config={origin:'https://friday.example.it',applicationId:'it.example.friday',versionCode:1,versionName:'0.1.0',sha256CertFingerprints:['AB:'.repeat(31)+'AB']};
test('Android association uses a validated origin, package and signing fingerprints',()=>{
 const result=validateAndroidConfig(config),links=assetLinks(result);assert.equal(result.origin,config.origin);assert.equal(links[0].target.package_name,config.applicationId);assert.equal(links[0].target.sha256_cert_fingerprints[0],config.sha256CertFingerprints[0]);assert.deepEqual(assetLinks({...result,sha256CertFingerprints:[]}),[]);
 assert.equal(validateAndroidConfig({...config,applicationId:'it.friday'}).applicationId,'it.friday');assert.throws(()=>validateAndroidConfig({...config,password:'must-not-be-here'}));
 for(const patch of [{origin:'http://example.it'},{origin:'https://user:password@example.it'},{origin:'https://example.it/path'},{origin:'https://localhost'},{origin:'https://127.0.0.1'},{applicationId:'CONFIGURE'},{versionCode:0},{sha256CertFingerprints:['invalid']}])assert.throws(()=>validateAndroidConfig({...config,...patch}));
});
