import ClickhouseTimeoutError from "src/errors/clickhouse-timeout.error";
import ClickhouseError from "src/errors/clickhouse.error";

describe("ClickhouseTimeoutError", () => {
	describe("constructor", () => {
		it("должен создать экземпляр ClickhouseTimeoutError с сообщением", () => {
			const error = new ClickhouseTimeoutError("Request timeout");

			expect(error).toBeInstanceOf(ClickhouseTimeoutError);
			expect(error).toBeInstanceOf(ClickhouseError);
			expect(error).toBeInstanceOf(Error);
			expect(error.message).toBe("Request timeout");
			expect(error.name).toBe("ClickhouseTimeoutError");
		});

		it("должен установить правильное имя ошибки", () => {
			const error = new ClickhouseTimeoutError("Request timeout");

			expect(error.name).toBe("ClickhouseTimeoutError");
		});

		it("должен иметь readonly свойство message", () => {
			const error = new ClickhouseTimeoutError("Request timeout");

			expect(error.message).toBe("Request timeout");
		});

		it("должен сохранить значение таймаута", () => {
			const timeout = 5000;
			const error = new ClickhouseTimeoutError("Request timeout", timeout);

			expect(error.timeout).toBe(timeout);
		});

		it("должен работать без значения таймаута", () => {
			const error = new ClickhouseTimeoutError("Request timeout");

			expect(error.timeout).toBeUndefined();
		});

		it("должен сохранить таймаут равный нулю", () => {
			const timeout = 0;
			const error = new ClickhouseTimeoutError("Request timeout", timeout);

			expect(error.timeout).toBe(0);
		});
	});
});
