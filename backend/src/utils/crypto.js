import crypto from "crypto";

const algorithm="aes-256-cbc";
// Read when first used, so the server still starts without ENCRYPTION_KEY (only Gmail sync needs it).
const getKey=()=>{
    if(!process.env.ENCRYPTION_KEY) throw new Error("ENCRYPTION_KEY is not set (needed for Gmail sync)");
    return Buffer.from(process.env.ENCRYPTION_KEY,"base64");         // base 64 is what is needed
};
const ivLength=16;

export function encryptObject(obj){
    const iv=crypto.randomBytes(ivLength);
    const cipher=crypto.createCipheriv(algorithm,getKey(),iv);
    let encrypted=cipher.update(JSON.stringify(obj),"utf8","base64");
    encrypted+=cipher.final("base64");
    return {iv:iv.toString("base64"),data:encrypted};
}

export function decryptObject(encObj){
    if(!encObj?.iv || !encObj?.data){
        throw new Error("Invalid encrypted object");
    }
    const iv=Buffer.from(encObj.iv,"base64");
    const decipher=crypto.createDecipheriv(algorithm,getKey(),iv);
    let decrypted=decipher.update(encObj.data,"base64","utf8");
    decrypted+=decipher.final("utf8");
    return JSON.parse(decrypted);
}
