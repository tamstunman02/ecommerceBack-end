import "dotenv/config"
import http from "http"
import app from "./app.js"
import { startAuctionCloseJob } from "./jobs/auctionClose.job.js"
import { initSocket } from "./lib/socket.js"

const PORT = process.env.PORT || 5000

const server = http.createServer(app)
initSocket(server)

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`)
})

startAuctionCloseJob()