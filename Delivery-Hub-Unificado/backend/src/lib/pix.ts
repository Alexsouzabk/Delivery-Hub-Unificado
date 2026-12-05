function tlv(id: string, value: string) {
  const length = value.length.toString().padStart(2, "0");
  return `${id}${length}${value}`;
}

function crc16(payload: string) {
  let crc = 0xffff;
  for (const char of payload) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0
        ? (crc << 1 ^ 0x1021) & 0xffff
        : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function createPixPayload({
  key,
  merchantName,
  merchantCity,
  amount,
  txid = "***",
}: {
  key: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txid?: string;
}) {
  const gui = tlv("00", "br.gov.bcb.pix");
  const pixKey = tlv("01", key);
  const merchantAccount = tlv("26", gui + pixKey);
  const payload =
    tlv("00", "01") +
    tlv("01", "11") +
    merchantAccount +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amount.toFixed(2)) +
    tlv("58", "BR") +
    tlv("59", merchantName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 25).toUpperCase()) +
    tlv("60", merchantCity.normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 15).toUpperCase()) +
    tlv("62", tlv("05", txid));
  return `${payload}6304${crc16(payload + "6304")}`;
}
