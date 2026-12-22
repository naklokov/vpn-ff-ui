import { isValidRuMobile, normalizeRuPhone } from "./phone";

describe("телефоны пользователей", () => {
  test.each([
    ["89991234567", "+79991234567"],
    ["+7 (999) 123-45-67", "+79991234567"],
    ["9991234567", "+79991234567"],
  ])("нормализует %s", (input, expected) => {
    expect(normalizeRuPhone(input)).toBe(expected);
    expect(isValidRuMobile(input)).toBe(true);
  });

  test.each(["", "123", "+7 (999) 123-45"])("отклоняет неполный номер %s", (input) => {
    expect(isValidRuMobile(input)).toBe(false);
  });

  test("отклоняет городской номер", () => {
    expect(isValidRuMobile("+74951234567")).toBe(false);
  });

  test("отклоняет номер с лишними цифрами", () => {
    expect(isValidRuMobile("+799912345678")).toBe(false);
  });
});
