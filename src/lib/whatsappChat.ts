/** Opens a chat with CauseKind's WhatsApp number, with this message already typed. */
export const whatsappChatLink = (say = "Hi") => `https://wa.me/917887890208?text=${encodeURIComponent(say)}`;
