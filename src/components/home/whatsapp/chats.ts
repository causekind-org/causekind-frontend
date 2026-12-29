/** The sample chats on the home page. The wording follows the real bot (causekind-backend, package whatsapp). */

export type ChatMessage = {
  /** A small label in the middle of the chat, like "Today". */
  chip?: string;
  /** Green label, for good news. */
  good?: boolean;
  /** Sent by the visitor (green, on the right). Everything else is CauseKind. */
  mine?: boolean;
  title?: string;
  text?: string;
  img?: string;
  alt?: string;
  /** Rupees that count up under a fundraiser's title. */
  raised?: number;
  file?: string;
  replies?: string[];
};

const FEES = "/images/phone-demo/college-fees.webp";
const BOOKS = "/images/giving-demo/schoolbooks.webp";

const us = (text: string, more?: Partial<ChatMessage>): ChatMessage => ({ text, ...more });
const you = (text: string, more?: Partial<ChatMessage>): ChatMessage => ({ text, mine: true, ...more });
const chip = (label: string, good = false): ChatMessage => ({ chip: label, good });

const fundraiser = us("₹18,000 raised of ₹45,000", { img: FEES, alt: "A hand holding a stack of college books", title: "College fees for Imran", raised: 18000, replies: ["Donate now"] });
const thanks = us("Your gift has reached us safely.", { title: "Thank you, Priya!", file: "Donation certificate" });
const booksPhoto = you("", { img: BOOKS, alt: "Two school books and a pencil" });

/** Same order as CHOICES in HomeWhatsApp.tsx. */
export const DESKTOP_CHATS: ChatMessage[][] = [
  [
    chip("Today"), you("Hi, I want to donate money"),
    us("Thank you for giving! How would you like to help?", { replies: ["CauseKind campaigns", "Fundraisers"] }),
    you("Fundraisers"), fundraiser, you("₹500"),
    us("Tap below to pay securely with Razorpay.", { title: "Your payment link is ready", replies: ["Pay ₹500"] }),
    chip("Payment received", true), thanks,
  ],
  [
    chip("Today"), you("I want to give an item"),
    us("What is the item?"), you("School books"),
    us("Great! Please send a clear photo of the front."), booksPhoto,
    us("How would you like to donate this item?", { replies: ["CauseKind inventory", "Give directly"] }),
    you("Give directly"), us("Thanks! Your item details are saved."),
    chip("Next week"),
    us("Your school books are matched with a family in Vasai.", { title: "Priya, your kindness has found a home!", replies: ["Yes, I’ll give it"] }),
  ],
  [
    chip("Today"), you("I need help"),
    us("First, a few details about you and your family. Only our team sees them.", { title: "We are here to help", replies: ["Fill in details"] }),
    you("Done"), chip("Checked by our team", true),
    us("What would you like to do?", { title: "Your account is verified, Sunita!", replies: ["Request an item", "Raise a fundraiser"] }),
    you("Request an item"),
    us("We will look for a donor and message you here.", { title: "Your request is approved!" }),
    chip("A few days later"),
    us("A kind donor is giving you a school bag.", { title: "Good news, Sunita!", replies: ["Yes, I want it"] }),
  ],
  [
    chip("Today"), you("Talk to a human"),
    us("Thanks! Our team will get back to you within 24 hours."),
    chip("Our team joined", true),
    us("Hello! This is the CauseKind team. How can we help?"),
    you("I need to change my drop-off day"),
    us("No problem. Which day and time is good for you?"),
    you("Saturday morning"), us("Done. We have told the family too."),
  ],
];

/** Shorter, so each one fits the small chat card on a phone. */
export const PHONE_CHATS: ChatMessage[][] = [
  [
    you("I want to donate money"),
    us("How would you like to help?", { replies: ["Fundraisers"] }),
    fundraiser, you("₹500"), chip("Payment received", true), thanks,
  ],
  [
    you("I want to give an item"), us("What is the item?"), you("School books"),
    us("Great! Please send a clear photo of the front."), booksPhoto,
    chip("Next week"),
    us("Your school books are matched with a family in Vasai.", { title: "Your kindness has found a home!", replies: ["Yes, I’ll give it"] }),
  ],
  [
    you("I need help"),
    us("First, a few details about you and your family. Only our team sees them.", { title: "We are here to help" }),
    chip("Checked by our team", true),
    us("What would you like to do?", { title: "You are verified, Sunita!", replies: ["Request an item"] }),
    chip("A few days later"),
    us("A kind donor is giving you a school bag.", { title: "Good news, Sunita!", replies: ["Yes, I want it"] }),
  ],
  [
    you("Talk to a human"),
    us("Thanks! Our team will get back to you within 24 hours."),
    chip("Our team joined", true),
    us("Hello! This is the CauseKind team. How can we help?"),
    you("I need to change my drop-off day"),
    us("No problem. Which day and time is good for you?"),
  ],
];
