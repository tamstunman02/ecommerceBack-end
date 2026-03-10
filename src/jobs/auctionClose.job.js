import prisma from "../lib/prisma.js"

const closeExpiredAuctions = async () => {
  const now = new Date()
  try {
    const result = await prisma.products.updateMany({
      where: {
        type: "auction",
        status: "active",
        deleted_at: null,
        auction_end_time: {
          lte: now
        }
      },
      data: {
        status: "auction_ended",
        updated_at: now
      }
    })

    return result.count
  } catch (error) {
    console.error("Auction close job failed:", error)
    return 0
  }
}

export const startAuctionCloseJob = () => {
  closeExpiredAuctions()

  const intervalMs = 60 * 1000
  return setInterval(closeExpiredAuctions, intervalMs)
}
