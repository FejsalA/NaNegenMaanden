const dateFormat = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "full",
  timeZone: "Europe/Amsterdam",
});

const timeFormat = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Amsterdam",
});

const priceFormat = new Intl.NumberFormat("nl-NL", {
  style: "currency",
  currency: "EUR",
});

export const premiere = {
  slug: "nanegenmaanden",
  title: "NaNegenMaanden",
  description:
    "NaNegenMaanden is een documentaire die aandacht vraagt voor postnatale depressie. Door persoonlijke verhalen en verschillende perspectieven zichtbaar te maken, willen we bijdragen aan meer begrip, herkenning en openheid rondom mentale gezondheid na de bevalling.",
  startsAt: "2027-01-06T18:30:00+01:00",
  screeningStartsAt: "2027-01-06T19:00:00+01:00",
  endsAt: "2027-01-06T20:30:00+01:00",
  venue: "LAB111",
  room: "LAB81/2",
  city: "Amsterdam",
  capacity: 56,
  ticketPriceCents: 800,
} as const;

const startsAt = new Date(premiere.startsAt);
const endsAt = new Date(premiere.endsAt);

export const premiereDate = dateFormat.format(startsAt);
const screeningTime = timeFormat.format(new Date(premiere.screeningStartsAt));
export const arrivalMessage = `Je bent van ${timeFormat.format(startsAt)} tot ${screeningTime} uur van harte welkom voor de inloop.\nDe documentaire begint om ${screeningTime} uur.`;
export const premiereTime = `${timeFormat.format(startsAt)}–${timeFormat.format(endsAt)} uur`;
export function formatTicketAmount(cents: number) {
  return priceFormat.format(cents / 100);
}

export function ticketNumber(number: number) {
  return `NNM-${String(number).padStart(4, "0")}`;
}

export const ticketPrice = formatTicketAmount(premiere.ticketPriceCents);
export const salesStatus = "Ticketverkoop nog gesloten";
