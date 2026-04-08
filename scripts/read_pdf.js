const fs = require('fs');
const pdf = require('pdf-parse');

const args = process.argv.slice(2);
let dataBuffer = fs.readFileSync(args[0]);

pdf(dataBuffer).then(function(data) {
    console.log(data.text);
}).catch(function(error){
    console.error(error)
});
