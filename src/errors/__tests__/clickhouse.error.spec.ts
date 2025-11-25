import ClickhouseError from "src/errors/clickhouse.error";

describe("ClickhouseError", () => {
	describe("constructor", () => {
		it("должен создать экземпляр ClickhouseError с сообщением", () => {
			const error = new ClickhouseError("Test error");

			expect(error).toBeInstanceOf(ClickhouseError);
			expect(error).toBeInstanceOf(Error);
			expect(error.message).toBe("Test error");
			expect(error.name).toBe("ClickhouseError");
		});

		it("должен установить правильное имя ошибки", () => {
			const error = new ClickhouseError("Test error");

			expect(error.name).toBe("ClickhouseError");
		});

		it("должен иметь readonly свойство message", () => {
			const error = new ClickhouseError("Test error");

			expect(error.message).toBe("Test error");
		});
	});

	describe("fromError", () => {
		it("должен вернуть тот же экземпляр если передан ClickhouseError", () => {
			const originalError = new ClickhouseError("Original error");
			const result = ClickhouseError.fromError(originalError);

			expect(result).toBe(originalError);
			expect(result.message).toBe("Original error");
		});

		it("должен преобразовать Error в ClickhouseError", () => {
			const error = new Error("Standard error");
			const result = ClickhouseError.fromError(error);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Standard error");
		});

		it("должен использовать defaultMessage для Error без сообщения", () => {
			const error = new Error("");
			const result = ClickhouseError.fromError(error, "Default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Default message");
		});

		it("должен использовать дефолтное сообщение для Error без сообщения и defaultMessage", () => {
			const error = new Error("");
			const result = ClickhouseError.fromError(error);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("ClickHouse client error");
		});

		it("должен преобразовать unknown (строка) в ClickhouseError", () => {
			const unknownError = "String error";
			const result = ClickhouseError.fromError(unknownError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("String error");
		});

		it("должен преобразовать unknown (число) в ClickhouseError", () => {
			const unknownError = 123;
			const result = ClickhouseError.fromError(unknownError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("123");
		});

		it("должен преобразовать unknown (null) в ClickhouseError", () => {
			const unknownError = null;
			const result = ClickhouseError.fromError(unknownError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("null");
		});

		it("должен преобразовать unknown (undefined) в ClickhouseError", () => {
			const unknownError = undefined;
			const result = ClickhouseError.fromError(unknownError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("undefined");
		});

		it("должен использовать defaultMessage для unknown", () => {
			const unknownError = null;
			const result = ClickhouseError.fromError(unknownError, "Custom default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom default message");
		});

		it("должен использовать defaultMessage для unknown (строка) вместо String(error)", () => {
			const unknownError = "String error";
			const result = ClickhouseError.fromError(unknownError, "Custom default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom default message");
		});

		it("должен использовать defaultMessage для unknown (число) вместо String(error)", () => {
			const unknownError = 123;
			const result = ClickhouseError.fromError(unknownError, "Custom default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom default message");
		});

		it("должен использовать defaultMessage для unknown (объект) вместо String(error)", () => {
			const unknownError = { code: 500, message: "Server error" };
			const result = ClickhouseError.fromError(unknownError, "Custom default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom default message");
		});

		it("должен использовать defaultMessage для unknown (undefined) вместо дефолтного сообщения", () => {
			const unknownError = undefined;
			const result = ClickhouseError.fromError(unknownError, "Custom default message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom default message");
		});

		it("должен преобразовать объект в ClickhouseError", () => {
			const unknownError = { code: 500, message: "Server error" };
			const result = ClickhouseError.fromError(unknownError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("[object Object]");
		});

		it("должен обработать Error с пустым сообщением и использовать defaultMessage", () => {
			const error = new Error();
			const result = ClickhouseError.fromError(error, "Custom message");

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("Custom message");
		});

		it("должен использовать дефолтное сообщение когда String(error) возвращает пустую строку", () => {
			const emptyStringError = "";
			const result = ClickhouseError.fromError(emptyStringError);

			expect(result).toBeInstanceOf(ClickhouseError);
			expect(result.message).toBe("ClickHouse client error");
		});
	});
});
