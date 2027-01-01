/**
 * Meta's error codes: what each means and what to do, in plain words.
 * From Meta's own list, read on 2027-01-01:
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
 */
const MEANINGS: Record<string, string> = {
  // This one person
  "131049": "Meta limited marketing messages to this person. Wait at least 24 hours, then try once",
  "131026": "This number cannot get the message: not on WhatsApp, an old WhatsApp version, or new terms not accepted. Check the number",
  "131050": "This person stopped marketing messages from us. Do not send again",
  "130472": "Meta left this person out as part of its own experiment. Nothing to fix",
  "131047": "More than 24 hours since this person last wrote. Send a template instead",
  "131056": "Too many messages to this person in a short time. Wait, then try again",
  "131021": "Our own number cannot message itself. Use another number",
  // The template or its file
  "132000": "The number of values does not match the template. Fill in every value",
  "132001": "The template does not exist in this language, or is not approved",
  "132005": "The template text is too long with these values. Use shorter values",
  "132007": "The template breaks a WhatsApp policy. Change its text",
  "132012": "A value or file is not in the format the template needs",
  "132015": "Meta paused this template for low quality. Improve it and send it for approval again",
  "132016": "Meta switched this template off for good because of low quality. Make a new one",
  "131053": "The picture, video or file could not be uploaded. Try another file",
  "131051": "WhatsApp does not support this kind of message",
  "131008": "Something the message needs is missing. Tell the tech team",
  "131009": "A value in the message is not valid. Check the values",
  // Our account or number
  "131042": "Payment problem on our WhatsApp account. Check billing at Meta",
  "131048": "Our number is restricted because too many messages were blocked or marked as spam. Stop campaigns and check quality at Meta",
  "131031": "Our WhatsApp account is restricted or locked. Check it at Meta",
  "368": "Our WhatsApp account is restricted for breaking a policy. Check it at Meta",
  "130497": "Our account may not message people in this country",
  "131037": "Our number has no approved display name yet",
  "131045": "Our number is not registered correctly. Tell the tech team",
  "133010": "Our number is not registered with WhatsApp. Tell the tech team",
  "190": "The WhatsApp access token has expired. Tell the tech team",
  "131005": "Our app does not have the permission it needs. Tell the tech team",
  // Speed, or Meta itself
  "130429": "Sending too fast. Wait, then send more slowly",
  "80007": "Our account reached its sending rate limit. Wait, then try again",
  "131016": "A WhatsApp service is down for now. Try again later",
  "131057": "Our account is in maintenance at Meta. Try again later",
  "131000": "Unknown error at Meta. Try again",
};

export const whatsAppCodeMeaning = (code: string) => MEANINGS[code] ?? "No meaning saved here. Look this code up in Meta's error code list";

/** "Meta code 131026" or "HTTP 400 (code 132001) …" → the same text with "131026: what it means". */
export const whatsAppErrorInWords = (error: string | null | undefined) =>
  (error ?? "").replace(/\b(?:Meta )?code (\d+)\b/g, (_, code: string) => `${code}: ${whatsAppCodeMeaning(code)}`);
