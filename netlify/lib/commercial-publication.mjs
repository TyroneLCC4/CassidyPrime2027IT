// Candidate commercial publication and collection must remain disabled.
const COMMERCIAL_RELEASE_APPROVED=false;
export function commercialPublicationEnabled(){return COMMERCIAL_RELEASE_APPROVED}
export function calculateTaxDisplay(baseCents,tax){
 if(!Number.isSafeInteger(baseCents)||baseCents<0||baseCents>100000000||!tax)throw Error("Invalid price");
 if(tax.status==="not-registered")return {baseCents,taxCents:0,totalCents:baseCents,vatCharged:false};
 if(tax.status!=="registered"||!Number.isSafeInteger(tax.rateBasisPoints)||tax.rateBasisPoints<1||tax.rateBasisPoints>10000)throw Error("Confirmed VAT status and rate required");
 const taxCents=Math.round(baseCents*tax.rateBasisPoints/10000);
 return {baseCents,taxCents,totalCents:baseCents+taxCents,vatCharged:true};
}
