import { TicketService } from './ticket.service';

describe('TicketService dashboard statistics', () => {
  const createService = (avgHours: string | null) => {
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(
        avgHours === null ? null : { avgHours },
      ),
    };
    const ticketRepo = {
      count: jest
        .fn()
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const service = new TicketService(
      ticketRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    return { service, queryBuilder };
  };

  it('uses MySQL TIMESTAMPDIFF and returns the average in hours', async () => {
    const { service, queryBuilder } = createService('2.56');

    await expect(service.getDashboardStats()).resolves.toEqual({
      open: 4,
      inProgress: 2,
      resolved: 3,
      slaBreached: 1,
      avgResolutionHours: '2.6',
    });

    expect(queryBuilder.select).toHaveBeenCalledWith(
      'AVG(TIMESTAMPDIFF(SECOND, t.createdAt, t.resolvedAt) / 3600)',
      'avgHours',
    );
    expect(queryBuilder.where).toHaveBeenCalledWith(
      't.resolvedAt IS NOT NULL',
    );
  });

  it('keeps the average null when there are no resolved tickets', async () => {
    const { service } = createService(null);

    await expect(service.getDashboardStats()).resolves.toMatchObject({
      avgResolutionHours: null,
    });
  });
});
