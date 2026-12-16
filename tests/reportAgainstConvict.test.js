jest.mock('node-cron', () => ({ schedule: jest.fn() }));

jest.mock('../models/admin/reportActionSchema', () => ({
  ReportAction: { findOne: jest.fn(), find: jest.fn() },
  reportActionEnum: {
    PENDING: 'Pending',
    RESOLVED: 'Resolve',
    DISMISSED: 'Dismiss',
    WARN_CONVICT: 'Warn Convict',
    REMOVE_CONTENT: 'Remove Content',
    BLOCK_CONVICT: 'Block User',
    IGNORE: 'Ignore Report',
    CONVICT_REQUEST_TO_RESTORE_CONTENT: 'CONVICT_REQUEST_TO_RESTORE_CONTENT',
  },
}));

jest.mock('../models/reasonSchema', () => ({ findById: jest.fn() }));
jest.mock('../models/Articles', () => ({ findById: jest.fn(), findOne: jest.fn() }));
jest.mock('../models/Podcast', () => ({ findById: jest.fn() }));
jest.mock('../models/UserModel', () => ({ findById: jest.fn(), findOne: jest.fn(), find: jest.fn() }));
jest.mock('../models/commentSchema', () => ({ findById: jest.fn() }));
jest.mock('../models/admin/adminModel', () => ({}));
jest.mock('../models/events/adminContributionEvent', () => ({}));
jest.mock('../services/db/reportService', () => ({}));
jest.mock('../services/mqueue/producers/emailProducer', () => ({
  publishModerationEmailEvent: jest.fn().mockResolvedValue(undefined),
  publishAccountModerationEmailEvent: jest.fn().mockResolvedValue(undefined),
  EMAIL_EVENT_TYPES: {
    MODERATION: {
      INITIAL_REPORT_VICTIM: 'INITIAL_REPORT_VICTIM',
      INITIAL_REPORT_CONVICT: 'INITIAL_REPORT_CONVICT',
      BLOCK_CONVICT: 'BLOCK_CONVICT',
    },
    ACCOUNT: {
      RESTORE_REQUEST_RECEIVED: 'RESTORE_REQUEST_RECEIVED',
    },
  },
}));

const { ReportAction, reportActionEnum } = require('../models/admin/reportActionSchema');
const { getAllReportsAgainstConvict } = require('../controllers/reportController');

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('reportController.getAllReportsAgainstConvict (#22)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('queries ReportAction using action_taken instead of non-existent status field', async () => {
    const mockReports = [
      {
        _id: 'report1',
        convictId: 'user123',
        action_taken: reportActionEnum.WARN_CONVICT,
      },
    ];

    const leanMock = jest.fn().mockResolvedValue(mockReports);
    const chain = {
      populate: jest.fn().mockReturnThis(),
      lean: leanMock,
    };
    ReportAction.find.mockReturnValue(chain);

    const req = { userId: 'user123' };
    const res = createMockRes();

    await getAllReportsAgainstConvict(req, res, jest.fn());

    expect(ReportAction.find).toHaveBeenCalledTimes(1);
    const query = ReportAction.find.mock.calls[0][0];
    expect(query.convictId).toBe('user123');
    expect(query.status).toBeUndefined();
    expect(query.action_taken).toEqual({
      $in: [
        reportActionEnum.RESOLVED,
        reportActionEnum.DISMISSED,
        reportActionEnum.IGNORE,
        reportActionEnum.WARN_CONVICT,
        reportActionEnum.REMOVE_CONTENT,
        reportActionEnum.BLOCK_CONVICT,
      ],
    });
    expect(chain.populate).toHaveBeenCalledTimes(4);
    expect(leanMock).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(mockReports);
  });
});
