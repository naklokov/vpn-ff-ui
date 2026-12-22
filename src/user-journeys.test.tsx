import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { RegisterPage } from "./pages/RegisterPage";
import { PaymentPage } from "./pages/PaymentPage";
import { SupportPage } from "./pages/SupportPage";
import { PaymentFlowProvider } from "./model/paymentFlow";
import userEvent from "@testing-library/user-event";

const response = (data: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => "application/json" },
  json: async () => data,
  text: async () => JSON.stringify(data),
});

beforeEach(() => {
  sessionStorage.clear();
  global.fetch = jest.fn() as jest.Mock;
});

const renderPage = (page: React.ReactNode, url: string) =>
  render(<MemoryRouter initialEntries={[url]}><PaymentFlowProvider>{page}</PaymentFlowProvider></MemoryRouter>);

test("регистрация: заполнение формы, отправка и отображение ссылки", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(response({ subscriptionUrl: "https://example.test/subscription" }, 201));
  renderPage(<RegisterPage />, "/register?chatId=123");
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
  userEvent.type(screen.getByLabelText("Телефон"), "9991234567");
  fireEvent.change(screen.getByLabelText("Пароль", { exact: true }), { target: { value: "password123" } });
  fireEvent.change(screen.getByLabelText("Подтверждение пароля"), { target: { value: "password123" } });
  fireEvent.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
  expect(await screen.findByText("Регистрация успешна")).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toBe("/api/users");
  expect(JSON.parse(options.body)).toEqual(expect.objectContaining({
    email: "test@example.test",
    phone: "+79991234567",
    chatId: 123,
  }));
  expect(screen.getByRole("link", { name: "https://example.test/subscription" })).toHaveAttribute("href", "https://example.test/subscription");
});

test("регистрация: серверная ошибка остаётся видимой и форму можно исправить", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(response({ message: "Пользователь уже существует" }, 409));
  renderPage(<RegisterPage />, "/register");
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
  userEvent.type(screen.getByLabelText("Телефон"), "9991234567");
  fireEvent.change(screen.getByLabelText("Пароль", { exact: true }), { target: { value: "password123" } });
  fireEvent.change(screen.getByLabelText("Подтверждение пароля"), { target: { value: "password123" } });
  fireEvent.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
  expect(await screen.findByText("Пользователь уже существует")).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toBeInTheDocument();
});

test("регистрация: несовпадающие пароли не отправляются на сервер", async () => {
  renderPage(<RegisterPage />, "/register");
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
  userEvent.type(screen.getByLabelText("Телефон"), "9991234567");
  fireEvent.change(screen.getByLabelText("Пароль", { exact: true }), { target: { value: "password123" } });
  fireEvent.change(screen.getByLabelText("Подтверждение пароля"), { target: { value: "different" } });
  fireEvent.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
  expect(await screen.findByText("Пароли не совпадают")).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

test("оплата: выбор периода, подтверждение и создание платежа после проверки чека", async () => {
  (global.fetch as jest.Mock)
    .mockResolvedValueOnce(response({ result: true }))
    .mockResolvedValueOnce(response({ _id: "payment-1" }, 201));
  const { container } = renderPage(<PaymentPage />, "/payment");
  userEvent.type(screen.getByLabelText("Телефон для оплаты"), "9991234567");
  fireEvent.click(screen.getByText("3 месяца"));
  fireEvent.click(screen.getByRole("button", { name: "Далее" }));
  fireEvent.click(await screen.findByRole("button", { name: "Я перевёл" }));
  const file = new File(["receipt"], "receipt.pdf", { type: "application/pdf" });
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Отправить квитанцию" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Подтверждаю" }));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  const calls = (global.fetch as jest.Mock).mock.calls;
  expect(calls[0][0]).toBe("/api/payments/check-payment");
  expect(calls[1][0]).toBe("/api/payments");
  expect(JSON.parse(calls[1][1].body)).toEqual(expect.objectContaining({
    period: 3, amount: 750, phone: "+79991234567", receiptFileName: "receipt.pdf",
  }));
  expect(await screen.findByText("Ваш период продлён")).toBeInTheDocument();
});

test("оплата: неподтверждённый чек не создаёт платёж", async () => {
  (global.fetch as jest.Mock).mockResolvedValue(response({ result: false }));
  const { container } = renderPage(<PaymentPage />, "/payment");
  userEvent.type(screen.getByLabelText("Телефон для оплаты"), "9991234567");
  fireEvent.click(screen.getByRole("button", { name: "Далее" }));
  fireEvent.click(await screen.findByRole("button", { name: "Я перевёл" }));
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["bad"], "receipt.pdf", { type: "application/pdf" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Отправить квитанцию" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Подтверждаю" }));
  expect(await screen.findByText(/Сумма в квитанции не совпадает/)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe("/api/payments/check-payment");
});

test("поддержка: пользователь видит доступные каналы связи", () => {
  renderPage(<SupportPage />, "/support");
  expect(screen.getByRole("heading", { name: "Служба поддержки" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Telegram/ })).toHaveAttribute("href", expect.stringMatching(/^https:\/\/t\.me\//));
  expect(screen.getByRole("link", { name: /ВКонтакте/ })).toHaveAttribute("href", expect.stringMatching(/^https:\/\/vk\.ru\//));
});
