const canvas = document.getElementById('background-canvas');
const ctx = canvas.getContext('2d');

let width = canvas.width = window.innerWidth;
let height = canvas.height = window.innerHeight;

let particlesArray = [];
const numberOfParticles = 100;

window.onresize = () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles(); 
};

class Beam {
    constructor(x, y, angle, color) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.color = color;
        this.length = height * 1.5;
        this.width = 100;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        
        const gradient = ctx.createLinearGradient(0, -this.length / 2, 0, this.length / 2);
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(0.5, this.color);
        gradient.addColorStop(1, 'transparent');

        ctx.fillStyle = gradient;
        ctx.globalAlpha = 0.1; 
        ctx.fillRect(-this.width / 2, -this.length / 2, this.width, this.length);
        
        ctx.restore();
    }
}
        
class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.size = Math.random() * 2 + 1;
        this.speedX = (Math.random() * 0.4 - 0.2); 
        this.speedY = (Math.random() * 0.4 - 0.2); 
        this.color = Math.random() > 0.5 ? '#e900ff' : '#50009c';
        this.opacity = Math.random() * 0.3 + 0.1;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;

        // Reset particle if it goes off screen
        if (this.x > width + this.size || this.x < -this.size) {
             this.x = this.speedX > 0 ? -this.size : width + this.size;
             this.y = Math.random() * height;
        }
        if (this.y > height + this.size || this.y < -this.size) {
             this.y = this.speedY > 0 ? -this.size : height + this.size;
             this.x = Math.random() * width;
        }
    }

    draw() {
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.opacity;
        ctx.fill();
        ctx.restore();
    }
}

function initParticles() {
    particlesArray = []; 
    for (let i = 0; i < numberOfParticles; i++) {
        particlesArray.push(new Particle());
    }
}


const beams = [
    new Beam(width * 0.1, height / 2, -25, '#e900ff'),
    new Beam(width * 0.3, height / 2, -35, '#50009c'),
    new Beam(width * 0.5, height / 2, -45, '#e900ff'),
    new Beam(width * 0.9, height / 2, 25, '#e900ff'),
    new Beam(width * 0.7, height / 2, 35, '#50009c'),
    new Beam(width * 0.5, height / 2, 45, '#e900ff'),
];
        
let time = 0;

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    // Draw particles behind the beams
    particlesArray.forEach(particle => {
        particle.update();
        particle.draw();
    });

    time += 0.005;

    beams.forEach(beam => {
        // Subtle movement
        beam.angle += Math.sin(time) * 0.05;
        beam.draw();
    });

    requestAnimationFrame(animate);
}
        
initParticles();
animate();