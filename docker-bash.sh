# Stop all services
docker-compose -f docker-compose.light.yml down -v

# Start services with dependency order
docker-compose -f docker-compose.light.yml up -d zookeeper
sleep 10
docker-compose -f docker-compose.light.yml up -d kafka
sleep 20
docker-compose -f docker-compose.light.yml up -d

# Check logs
#docker-compose logs -f kafka