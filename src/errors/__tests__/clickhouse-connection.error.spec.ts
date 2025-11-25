import ClickhouseConnectionError from "src/errors/clickhouse-connection.error";
import ClickhouseError from "src/errors/clickhouse.error";

describe("ClickhouseConnectionError", () => {
	describe("constructor", () => {
		it("должен создать экземпляр ClickhouseConnectionError с сообщением", () => {
			const error = new ClickhouseConnectionError("Connection failed");

			expect(error).toBeInstanceOf(ClickhouseConnectionError);
			expect(error).toBeInstanceOf(ClickhouseError);
			expect(error).toBeInstanceOf(Error);
			expect(error.message).toBe("Connection failed");
			expect(error.name).toBe("ClickhouseConnectionError");
		});

		it("должен установить правильное имя ошибки", () => {
			const error = new ClickhouseConnectionError("Connection failed");

			expect(error.name).toBe("ClickhouseConnectionError");
		});

		it("должен иметь readonly свойство message", () => {
			const error = new ClickhouseConnectionError("Connection failed");

			expect(error.message).toBe("Connection failed");
		});

		it("должен сохранить причину ошибки", () => {
			const cause = new Error("Network error");
			const error = new ClickhouseConnectionError("Connection failed", cause);

			expect(error.cause).toBe(cause);
			expect(error.cause?.message).toBe("Network error");
		});

		it("должен работать без причины ошибки", () => {
			const error = new ClickhouseConnectionError("Connection failed");

			expect(error.cause).toBeUndefined();
		});
	});
});
