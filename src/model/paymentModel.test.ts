import { submitPaymentReceipt, validateReceiptFile } from "./paymentModel";
import { checkPaymentApi, createPaymentApi } from "../api/paymentApi";

jest.mock("../api/paymentApi");
const check = checkPaymentApi as jest.MockedFunction<typeof checkPaymentApi>;
const create = createPaymentApi as jest.MockedFunction<typeof createPaymentApi>;

beforeEach(() => jest.resetAllMocks());

test.each([
  ["receipt.pdf", "application/pdf"],
  ["receipt.PNG", "image/png"],
  ["receipt.jpg", "image/jpeg"],
])("принимает чек %s", (name, type) => {
  expect(validateReceiptFile(new File(["receipt"], name, { type }))).toBeNull();
});

test("отклоняет неподдерживаемый тип и расширение", () => {
  expect(validateReceiptFile(new File(["x"], "receipt.exe", { type: "application/octet-stream" }))).not.toBeNull();
  expect(validateReceiptFile(new File(["x"], "receipt.exe", { type: "application/pdf" }))).not.toBeNull();
});

test("отклоняет файл больше 15 МБ", () => {
  const file = new File([new Uint8Array(15 * 1024 * 1024 + 1)], "receipt.pdf", { type: "application/pdf" });
  expect(validateReceiptFile(file)).toMatch(/15 МБ/);
});

test("не создаёт платёж при несовпадении суммы чека", async () => {
  check.mockResolvedValue({ result: false });
  await expect(submitPaymentReceipt(1, 300, "89991234567", new File(["receipt"], "receipt.pdf", { type: "application/pdf" }))).rejects.toThrow(/не совпадает/);
  expect(create).not.toHaveBeenCalled();
});

test("проверяет чек до создания платежа и передаёт нормализованный телефон", async () => {
  check.mockResolvedValue({ result: true });
  create.mockResolvedValue({ _id: "test-id", period: 1, amount: 300, phone: "+79991234567", date: "2026-01-01" });
  const result = await submitPaymentReceipt(1, 300, "89991234567", new File(["receipt"], "receipt.pdf", { type: "application/pdf" }));
  expect(result.paymentId).toBe("test-id");
  expect(check).toHaveBeenCalledWith(300, expect.any(String), "application/pdf");
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ phone: "+79991234567", period: 1, amount: 300, receiptFileName: "receipt.pdf" }));
  expect(check.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
});
