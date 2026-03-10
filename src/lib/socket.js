import { Server } from "socket.io"

let ioInstance

export const initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  })

  ioInstance.on("connection", (socket) => {
    socket.on("join:product", (productId) => {
      if (productId) {
        socket.join(`product:${productId}`)
      }
    })

    socket.on("leave:product", (productId) => {
      if (productId) {
        socket.leave(`product:${productId}`)
      }
    })
  })

  return ioInstance
}

export const getIO = () => {
  if (!ioInstance) {
    throw new Error("Socket.io not initialized")
  }
  return ioInstance
}
