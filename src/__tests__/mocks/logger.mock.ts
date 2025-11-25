import { Injectable, Module } from "@nestjs/common";

// Мок LoggerService для тестов
@Injectable()
class MockLoggerService {
	setContext = jest.fn();
	log = jest.fn();
	info = jest.fn();
	warn = jest.fn();
	error = jest.fn();
}

// Мок LoggerModule для тестов
@Module({
	providers: [MockLoggerService],
	exports: [MockLoggerService],
})
class MockLoggerModule {}

export { MockLoggerModule as LoggerModule, MockLoggerService as LoggerService };
