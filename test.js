// const not = require('./src/strategies/notification.strategy');


// console.log('Notification strategy loaded:', not);


const { testOrderService, testUserService } = require('./test-grpc-server');

(
    async () => {
        try {

            // await testUserService()
            await testOrderService()
        } catch (error) {
            console.error(error)
        }
    }
)()
