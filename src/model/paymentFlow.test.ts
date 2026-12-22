import { getLastPaymentLocation, getPaymentIncomplete, parsePaymentPeriod, parsePaymentStep, persistLastPaymentLocation, persistPaymentIncomplete } from "./paymentFlow";

beforeEach(() => sessionStorage.clear());

test.each([[null, 1], ["invalid", 1], ["2", 2], ["3", 3], ["done", "done"]])("разбирает шаг %s", (input, expected) => {
  expect(parsePaymentStep(input as string | null)).toBe(expected);
});

test.each([[null, 1], ["6", 6], ["3", 3], ["99", 1]])("разбирает период %s", (input, expected) => {
  expect(parsePaymentPeriod(input as string | null)).toBe(expected);
});

test("очистка незавершённой оплаты удаляет сохранённый адрес", () => {
  persistPaymentIncomplete(true);
  persistLastPaymentLocation("?step=2&period=3");
  expect(getPaymentIncomplete()).toBe(true);
  expect(getLastPaymentLocation()).toBe("/payment?step=2&period=3");
  persistPaymentIncomplete(false);
  expect(getPaymentIncomplete()).toBe(false);
  expect(getLastPaymentLocation()).toBe("/payment?step=1");
});
