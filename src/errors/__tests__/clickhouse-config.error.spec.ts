import ClickhouseConfigError from "src/errors/clickhouse-config.error";
import ClickhouseError from "src/errors/clickhouse.error";

describe("ClickhouseConfigError", () => {
	describe("constructor", () => {
		it("должен создать экземпляр ClickhouseConfigError с сообщением", () => {
			const error = new ClickhouseConfigError("Invalid config");

			expect(error).toBeInstanceOf(ClickhouseConfigError);
			expect(error).toBeInstanceOf(ClickhouseError);
			expect(error).toBeInstanceOf(Error);
			expect(error.message).toBe("Invalid config");
			expect(error.name).toBe("ClickhouseConfigError");
		});

		it("должен установить правильное имя ошибки", () => {
			const error = new ClickhouseConfigError("Invalid config");

			expect(error.name).toBe("ClickhouseConfigError");
		});

		it("должен иметь readonly свойство message", () => {
			const error = new ClickhouseConfigError("Invalid config");

			expect(error.message).toBe("Invalid config");
		});

		it("должен сохранить конфигурацию", () => {
			const config = { url: "invalid", username: "test" };
			const error = new ClickhouseConfigError("Invalid config", config);

			expect(error.config).toBe(config);
			expect((error.config as { url: string }).url).toBe("invalid");
		});

		it("должен работать без конфигурации", () => {
			const error = new ClickhouseConfigError("Invalid config");

			expect(error.config).toBeUndefined();
		});

		it("должен сохранить конфигурацию как null", () => {
			const error = new ClickhouseConfigError("Invalid config", null);

			expect(error.config).toBeNull();
		});

		it("должен сохранить конфигурацию как объект", () => {
			const config = {
				url: "http://localhost:8123",
				username: "user",
				password: "pass",
			};
			const error = new ClickhouseConfigError("Invalid config", config);

			expect(error.config).toBe(config);
		});
	});
});
