#Задание 1
def print_welcome(name):
        print(f"Добро пожаловать, {name}!")
print_welcome("Алексей")
print_welcome("Мария")
print_welcome("Иван")
name = input("Введите ваше имя: ")
print_welcome(name)

#Задание 2
n = int(input())
def multiplication_table(n):
    for i in range(1, 11):
        print(f"{n} x {i} = {n * i}")

multiplication_table(n)

#Задание 3
a, operation, b = int(input()), (input()), int(input())
def calc(a, b, operation):
    if operation == "+":
        return a + b
    elif operation == "-":
        return a - b
    elif operation == "*":
        return a * b
    elif operation == "/" or operation == ":":
        if b != 0:
            return a / b
        else:
            return "Ошибка: деление на ноль"
    else:
        return "Ошибка: неизвестная операция"

calc(a, b, operation)

#Задание 4
def print_line(count, symbol='*'):
    print(symbol * count)

print_line(10)
print_line(5, '#')
print_line(symbol='-', count=20) 
for i in range(1, 6):
    print_line(i, '*')
for i in range(1, 6):
    print_line(i, '#')