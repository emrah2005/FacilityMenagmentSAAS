// Texts of the resident pages. TypeScript reports a language that misses a text.
const mk = {
  language: "Јазик",
  tryAgain: "Обиди се повторно",
  reportTitle: "Пријави проблем",
  reportHint: "Не ви треба корисничка сметка.",
  place: "Место",
  problem: "Што не е во ред?",
  problemHint: "Опишете го проблемот и каде точно се наоѓа.",
  category: "Вид на проблем",
  categories: {
    elevator: "Лифт",
    plumbing: "Вода и цевки",
    electrical: "Струја",
    heating: "Греење и ладење",
    structure: "Кров, ѕидови и врати",
    cleaning: "Чистење",
    security: "Брави и безбедност",
    other: "Друго",
  },
  name: "Име (не е задолжително)",
  email: "Е-пошта (не е задолжително)",
  phone: "Телефон (не е задолжително)",
  privacy:
    "Вашите податоци ги гледа само управителот на зградата, за да може да ве контактира.",
  emergency: "Ако има опасност за луѓе, прво јавете се на 112.",
  send: "Испрати",
  wait: "Почекајте…",
  offline: "Нема врска. Проверете го интернетот и обидете се повторно.",
  sent: "Пријавата е испратена. Зачувајте ја оваа страница: само преку неа можете да ја следите.",
  answered: "Пораката е испратена.",
  number: "Пријава бр.",
  yourReport: "Вашата пријава",
  progress: "Тек",
  you: "Вие",
  manager: "Управител",
  reply: "Порака до управителот",
  photos: {
    title: "Фотографии",
    add: "Додај фотографии",
    hint: "Фотографијата му помага на управителот. Избегнувајте лица и лични податоци.",
    added: "Фотографиите се испратени.",
    sending: (current: number, all: number) =>
      `Се испраќа ${current} од ${all}…`,
    unreadable: (name: string) =>
      `„${name}“ не може да се отвори како фотографија.`,
    refused: "Оваа датотека не е фотографија или е преголема.",
    limit: "За оваа пријава не може да се додадат повеќе фотографии.",
  },
  statuses: {
    received: "Примена",
    in_review: "Се разгледува",
    planned: "Закажана",
    in_progress: "Се работи",
    question: "Ви треба одговор",
    resolved: "Решена",
    closed: "Затворена",
    declined: "Одбиена",
    cancelled: "Откажана",
  },
  floor: "Кат",
  ground: "Приземје",
  basement: "Подрум",
  unit: "Стан",
  notActiveTitle: "Овој код не е активен",
  notActive: "Јавете се кај управителот на зградата.",
  notFoundTitle: "Пријавата не е пронајдена",
  notFound: "Проверете дали адресата е целосна.",
  errors: {
    problem: "Напишете барем 5 знаци",
    tooLong: "Текстот е предолг",
    email: "Внесете важечка е-пошта",
    phone: "Внесете важечки телефонски број",
    message: "Напишете порака",
    check: "Проверете ги полињата и обидете се повторно.",
    limit:
      "Има премногу пријави во моментов. Обидете се повторно подоцна. Ако е итно, јавете се кај управителот.",
    inactive: "Овој код повеќе не е активен. Јавете се кај управителот.",
    finished: "Оваа пријава е завршена и не прима нови пораки.",
    failed: "Настана грешка кај нас. Обидете се повторно малку подоцна.",
  },
};

export type ResidentTexts = typeof mk;

const en: ResidentTexts = {
  language: "Language",
  tryAgain: "Try again",
  reportTitle: "Report a problem",
  reportHint: "You do not need an account.",
  place: "Place",
  problem: "What is wrong?",
  problemHint: "Describe the problem and where exactly it is.",
  category: "Kind of problem",
  categories: {
    elevator: "Lift",
    plumbing: "Water and pipes",
    electrical: "Electricity",
    heating: "Heating and cooling",
    structure: "Roof, walls and doors",
    cleaning: "Cleaning",
    security: "Locks and security",
    other: "Other",
  },
  name: "Name (optional)",
  email: "Email (optional)",
  phone: "Phone (optional)",
  privacy:
    "Only the building manager sees your contact details, to be able to reach you.",
  emergency: "If people are in danger, call 112 first.",
  send: "Send",
  wait: "Please wait…",
  offline: "No connection. Check your internet and try again.",
  sent: "Your report was sent. Save this page: it is the only way to follow it.",
  answered: "Your message was sent.",
  number: "Report no.",
  yourReport: "Your report",
  progress: "Progress",
  you: "You",
  manager: "Manager",
  reply: "Message to the manager",
  photos: {
    title: "Photos",
    add: "Add photos",
    hint: "A photo helps the manager. Avoid faces and personal details.",
    added: "Your photos were sent.",
    sending: (current, all) => `Sending ${current} of ${all}…`,
    unreadable: (name) => `"${name}" cannot be opened as a photo.`,
    refused: "This file is not a photo, or it is too large.",
    limit: "No more photos can be added to this report.",
  },
  statuses: {
    received: "Received",
    in_review: "Being reviewed",
    planned: "Planned",
    in_progress: "In progress",
    question: "Your answer is needed",
    resolved: "Resolved",
    closed: "Closed",
    declined: "Declined",
    cancelled: "Cancelled",
  },
  floor: "Floor",
  ground: "Ground floor",
  basement: "Basement",
  unit: "Unit",
  notActiveTitle: "This code is not active",
  notActive: "Please contact the building manager.",
  notFoundTitle: "Report not found",
  notFound: "Check that the address is complete.",
  errors: {
    problem: "Write at least 5 characters",
    tooLong: "The text is too long",
    email: "Enter a valid email address",
    phone: "Enter a valid phone number",
    message: "Write a message",
    check: "Check the form and try again.",
    limit:
      "There are too many reports right now. Try again later. If it is urgent, call the building manager.",
    inactive: "This code is no longer active. Please contact the manager.",
    finished: "This report is finished and takes no new messages.",
    failed: "Something went wrong on our side. Try again in a moment.",
  },
};

const texts = { mk, en };
export type Language = keyof typeof texts;

export const languageNames: Record<Language, string> = {
  mk: "Македонски",
  en: "English",
};

// Most residents and staff speak Macedonian, so that is the default.
export const readLanguage = (value: unknown): Language =>
  value === "en" ? "en" : "mk";
export const residentTexts = (language: Language) => texts[language];

export type PublicStatus = keyof ResidentTexts["statuses"];
