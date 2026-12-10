export function getChennaiIstHours(): number {
  const now = new Date();
  const utcMinutes =
    now.getUTCHours() * 60 +
    now.getUTCMinutes() +
    now.getUTCSeconds() / 60;
  const istMinutes = (utcMinutes + 330) % 1440;
  return istMinutes / 60;
}
