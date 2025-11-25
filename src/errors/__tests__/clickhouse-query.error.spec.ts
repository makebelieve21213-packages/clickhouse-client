import ClickhouseQueryError from "src/errors/clickhouse-query.error";
import ClickhouseError from "src/errors/clickhouse.error";

describe("ClickhouseQueryError", () => {
	describe("constructor", () => {
		it("должен создать экземпляр ClickhouseQueryError с сообщением", () => {
			const error = new ClickhouseQueryError("Query failed");

			expect(error).toBeInstanceOf(ClickhouseQueryError);
			expect(error).toBeInstanceOf(ClickhouseError);
			expect(error).toBeInstanceOf(Error);
			expect(error.message).toBe("Query failed");
			expect(error.name).toBe("ClickhouseQueryError");
		});

		it("должен установить правильное имя ошибки", () => {
			const error = new ClickhouseQueryError("Query failed");

			expect(error.name).toBe("ClickhouseQueryError");
		});

		it("должен иметь readonly свойство message", () => {
			const error = new ClickhouseQueryError("Query failed");

			expect(error.message).toBe("Query failed");
		});

		it("должен сохранить SQL запрос", () => {
			const query = "SELECT * FROM table";
			const error = new ClickhouseQueryError("Query failed", query);

			expect(error.query).toBe(query);
		});

		it("должен сохранить причину ошибки", () => {
			const cause = new Error("Syntax error");
			const error = new ClickhouseQueryError("Query failed", undefined, cause);

			expect(error.cause).toBe(cause);
			expect(error.cause?.message).toBe("Syntax error");
		});

		it("должен сохранить и запрос и причину ошибки", () => {
			const query = "SELECT * FROM table";
			const cause = new Error("Syntax error");
			const error = new ClickhouseQueryError("Query failed", query, cause);

			expect(error.query).toBe(query);
			expect(error.cause).toBe(cause);
		});

		it("должен работать без запроса и причины ошибки", () => {
			const error = new ClickhouseQueryError("Query failed");

			expect(error.query).toBeUndefined();
			expect(error.cause).toBeUndefined();
		});
	});
});
