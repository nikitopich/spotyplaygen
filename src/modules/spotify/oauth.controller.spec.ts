import { Test, TestingModule } from '@nestjs/testing';
import { OAuthController } from './oauth.controller';
import { OAuthService } from './services/oauth.service';
import { getBotToken } from 'nestjs-telegraf';

const mockOAuth = { exchangeCode: jest.fn() };
const mockBot = { telegram: { sendMessage: jest.fn() } };

describe('OAuthController', () => {
  let controller: OAuthController;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OAuthController],
      providers: [
        { provide: OAuthService, useValue: mockOAuth },
        { provide: getBotToken(), useValue: mockBot },
      ],
    }).compile();
    controller = module.get(OAuthController);
  });

  // TC-12-01: token stored + Telegram message sent on valid callback
  it('exchanges code and sends Telegram confirmation', async () => {
    mockOAuth.exchangeCode.mockResolvedValue(undefined);
    mockBot.telegram.sendMessage.mockResolvedValue(undefined);

    await controller.callback({ code: 'auth-code', state: '12345' });

    expect(mockOAuth.exchangeCode).toHaveBeenCalledWith('auth-code', 12345);
    expect(mockBot.telegram.sendMessage).toHaveBeenCalledWith(
      12345,
      expect.stringContaining('/generate'),
    );
  });

  // TC-12-02: invalid state (non-numeric) → throws BadRequestException
  it('throws BadRequestException when state is non-numeric', async () => {
    const { BadRequestException } = await import('@nestjs/common');

    await expect(
      controller.callback({ code: 'code', state: 'not-a-number' }),
    ).rejects.toThrow(BadRequestException);

    expect(mockOAuth.exchangeCode).not.toHaveBeenCalled();
  });
});
