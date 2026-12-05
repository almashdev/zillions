import type { SanmarConfig } from './index';

/** A feed that answers from memory (SANMAR_FAKE outside production, and tests): same shape as the guide's sample answer. */
export function fakeBulkXml(styles = 60): string {
  const items: string[] = [];
  for (let i = 1; i <= styles; i++) {
    for (const [ci, color] of ['Black', 'White'].entries()) {
      for (const size of ['S', 'M', 'L']) {
        items.push(`<ns2:Product><ns1:productId>${i}${ci}${size}-1</ns1:productId><ns1:productName>ATCTM TEST TEE ${i}</ns1:productName><ns1:frProductName>x</ns1:frProductName><ns1:style>TS${String(i).padStart(3, '0')}</ns1:style><ns1:size>${size}</ns1:size><ns1:swatchColor>${color}</ns1:swatchColor><ns1:description></ns1:description><ns1:brand>ATC</ns1:brand><ns1:image>https://media.sanmarcanada.com/catalog/product/t/s/ts${i}.jpg</ns1:image><ns1:weight>0.2</ns1:weight><ns1:caseSize>6</ns1:caseSize><ns1:quantity>${100 + i}</ns1:quantity><ns1:price>${(3 + (i % 7)).toFixed(2)}</ns1:price><ns1:salePrice></ns1:salePrice><ns1:saleEndDate></ns1:saleEndDate><ns1:priceGroup>NR</ns1:priceGroup></ns2:Product>`);
      }
    }
  }
  return `<?xml version="1.0"?><SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns1="https://edi.atc-apparel.com/bulk-data/" xmlns:ns2="https://edi.atc-apparel.com/bulk-data/"><SOAP-ENV:Body><ns2:GetBulkDataResponse><ProductInventoryArray>${items.join('')}</ProductInventoryArray><ns1:ServiceMessageArray><ns1:ServiceMessage><ns1:code>200</ns1:code><ns1:description>No Error - Information Requested.</ns1:description><ns1:severity>Information</ns1:severity></ns1:ServiceMessage></ns1:ServiceMessageArray></ns2:GetBulkDataResponse></SOAP-ENV:Body></SOAP-ENV:Envelope>`;
}
export const fakeConfig: SanmarConfig = { id: 'fake', password: 'fake', url: 'https://sanmar.example.test/bulk' };
